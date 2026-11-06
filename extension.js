/*
 * Copyright 2026 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     https://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as Dialog from 'resource:///org/gnome/shell/ui/dialog.js';
import * as ModalDialog from 'resource:///org/gnome/shell/ui/modalDialog.js';
import St from 'gi://St';
import Gio from 'gi://Gio';
import GioUnix from 'gi://GioUnix';
import GLib from 'gi://GLib';
import GObject from 'gi://GObject';
import Clutter from 'gi://Clutter';

const DefinitionDialog = GObject.registerClass(
class DefinitionDialog extends ModalDialog.ModalDialog {
    _init(title, fullText) {
        super._init({ styleClass: 'dict-definition-dialog' });
        this.dialogLayout._dialog.style = 'width: 700px; min-height: 450px; padding: 20px;';

        const content = new Dialog.MessageDialogContent({
            title: title,
        });
        this.contentLayout.add_child(content);

        const box = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
            y_expand: true,
        });

        const textLabel = new St.Label({
            text: fullText,
            style: 'font-family: monospace; font-size: 11pt; color: #ffffff;',
            x_expand: true,
            y_expand: true,
        });
        textLabel.clutter_text.line_wrap = true;
        box.add_child(textLabel);

        const scrollView = new St.ScrollView({
            style: 'height: 380px; width: 660px; padding: 8px;',
            x_expand: true,
            y_expand: true,
            overlay_scrollbars: true,
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.AUTOMATIC,
            child: box,
        });

        this.contentLayout.add_child(scrollView);

        this.addButton({
            label: 'Copy',
            action: () => {
                const clipboard = St.Clipboard.get_default();
                clipboard.set_text(St.ClipboardType.CLIPBOARD, fullText);
            },
            key: Clutter.KEY_c,
        });

        this.addButton({
            label: 'Close',
            action: () => {
                this.close();
            },
            key: Clutter.KEY_Escape,
            default: true,
        });
    }
});

// Queries longer than this are not dictionary headwords; skip them.
const MAX_QUERY_LENGTH = 128;

// `dict` exits with this status when it cannot connect to any server.
const DICT_EXIT_NO_SERVER = 41;

const INSTALL_INSTRUCTIONS =
    'Debian / Ubuntu / Linux Mint:\n' +
    '  sudo apt install dict dictd dict-gcide dict-wn\n\n' +
    'Fedora / RHEL:\n' +
    '  sudo dnf install dictd\n' +
    '  sudo systemctl enable --now dictd\n\n' +
    'Arch Linux:\n' +
    '  sudo pacman -S dictd\n' +
    '  sudo systemctl enable --now dictd\n\n' +
    'openSUSE:\n' +
    '  sudo zypper install dict';

class DictSearchProvider {
    constructor(extension) {
        this._extension = extension;
        this.id = 'dictit';
        this.title = 'DICTIT';
        this.isSubsearchable = true;
        this.canLaunchSearch = true;
        this._resultsCache = new Map();
        this._openDialogTimeoutId = null;
        this._activeDialog = null;

        this.appInfo = this._createAppInfo();
    }

    destroy() {
        if (this._openDialogTimeoutId) {
            GLib.Source.remove(this._openDialogTimeoutId);
            this._openDialogTimeoutId = null;
        }
        this._closeActiveDialog();
        this._resultsCache.clear();
    }

    _closeActiveDialog() {
        const dialog = this._activeDialog;
        if (!dialog)
            return;

        this._activeDialog = null;
        // Release the modal grab synchronously; destroying an open
        // ModalDialog alone does not pop its grab.
        dialog.popModal();
        dialog.destroy();
    }

    _setInfoResult(id, title, description, fullText) {
        this._resultsCache.clear();
        this._resultsCache.set(id, {
            id,
            title,
            description,
            fullText,
            dictName: 'System',
        });
        return [id];
    }

    _createAppInfo() {
        const candidateIds = [
            'dictit.desktop',
            'dict-search-provider.desktop',
            'org.gnome.Dictionary.desktop',
            'org.gnome.TextEditor.desktop',
            'org.gnome.Terminal.desktop',
        ];

        for (const id of candidateIds) {
            try {
                const app = GioUnix.DesktopAppInfo.new(id);
                if (app && app.should_show())
                    return app;
            } catch (e) {}
        }

        try {
            const defaultApp = Gio.AppInfo.get_default_for_type('text/plain', false);
            if (defaultApp)
                return defaultApp;
        } catch (e) {}

        return null;
    }

    launchSearch(_terms) {
    }


    async getInitialResultSet(terms, cancellable) {
        return this._getResultSet(terms, cancellable);
    }

    async getSubsearchResultSet(previousResults, terms, cancellable) {
        return this._getResultSet(terms, cancellable);
    }

    async _getResultSet(terms, cancellable) {
        if (!terms || terms.length === 0) {
            return [];
        }

        const query = terms.join(' ').trim();
        if (!query || query.length > MAX_QUERY_LENGTH || /[\r\n\0]/.test(query)) {
            return [];
        }

        if (!GLib.find_program_in_path('dict')) {
            console.warn('[DictSearchProvider] "dict" command not found in PATH');
            return this._setInfoResult(
                'dict-missing-dependency',
                'Missing Dependency: dict',
                'The "dict" CLI command is not installed. Click for installation instructions.',
                'DictIt requires the "dict" command-line client and a local "dictd" ' +
                'dictionary server.\n\nTo install them on your system:\n\n' +
                INSTALL_INSTRUCTIONS);
        }

        let cancelId = 0;
        try {
            // Query only the local dictd server: never fall back to a remote
            // cleartext server, and never parse the query as a dict option.
            const proc = new Gio.Subprocess({
                argv: ['dict', '-h', 'localhost', '--', query],
                flags: Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE,
            });
            proc.init(cancellable);

            // Kill the subprocess when GNOME Shell cancels an outdated search.
            if (cancellable)
                cancelId = cancellable.connect(() => proc.force_exit());

            const { stdout, stderr, cancelled } = await new Promise((resolve, reject) => {
                proc.communicate_utf8_async(null, cancellable, (proc, res) => {
                    try {
                        const [ok, stdout, stderr] = proc.communicate_utf8_finish(res);
                        resolve({ ok, stdout, stderr });
                    } catch (e) {
                        if (e.matches && e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED)) {
                            resolve({ ok: false, stdout: '', stderr: '', cancelled: true });
                        } else {
                            reject(e);
                        }
                    }
                });
            });

            if (cancelled || cancellable?.is_cancelled()) {
                return [];
            }

            const exitStatus = proc.get_if_exited() ? proc.get_exit_status() : -1;
            if (exitStatus === DICT_EXIT_NO_SERVER ||
                /cannot connect|connection refused/i.test(stderr || '')) {
                return this._setInfoResult(
                    'dict-server-unavailable',
                    'Local dictd server unavailable',
                    'Cannot connect to dictd on localhost. Click for setup instructions.',
                    'DictIt only queries a local "dictd" dictionary server ' +
                    '(localhost) and could not connect to it.\n\n' +
                    'Install and start a local dictd server with dictionary ' +
                    'databases:\n\n' + INSTALL_INSTRUCTIONS);
            }

            if (!stdout || stdout.includes('No definitions found')) {
                return [];
            }

            const parsedResults = this._parseDictOutput(stdout, query);

            this._resultsCache.clear();
            const resultIds = [];
            for (const item of parsedResults) {
                this._resultsCache.set(item.id, item);
                resultIds.push(item.id);
            }

            return resultIds;
        } catch (e) {
            console.error('[DictSearchProvider] Error executing dict:', e.message);
            return [];
        } finally {
            if (cancelId)
                cancellable.disconnect(cancelId);
        }
    }

    _cleanShortDescription(body, query) {
        if (!body) return '';

        const lines = body.split('\n').map(l => l.trim()).filter(l => l.length > 0);
        const cleanedLines = [];

        for (let line of lines) {
            // Remove slash pronunciations: //həˈloʊ//
            line = line.replace(/\/\/[^\/]+\/\//g, '');

            // Remove backslash pronunciations: \Hel*lo"\
            line = line.replace(/\\.*?\\/g, '');

            // Remove parenthetical pronunciations e.g. (k[o^]m...)
            line = line.replace(/\([k\^\s\[\]=*~a-zA-Z"'\-]+\)/g, '');

            // Remove angle bracket tags like <interjection>, <noun>
            line = line.replace(/<[^>]+>/g, '');

            // Remove headword + part of speech e.g. "Hello , interj. & n." or "hello"
            const escapedQuery = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const headwordRegex = new RegExp(`^${escapedQuery}\\s*(,\\s*)?(interj\\.?|n\\.?|v\\.?|adj\\.?|adv\\.?|prep\\.?|conj\\.?|pron\\.?|vt\\.?|vi\\.?|&|\\s)*`, 'i');
            line = line.replace(headwordRegex, '');

            // Remove leading punctuation/whitespace
            line = line.replace(/^[\s,.;:-]+/, '');

            if (line.length > 0) {
                cleanedLines.push(line);
            }
        }

        let result = cleanedLines.join(' ');
        if (result.length > 150) {
            result = result.substring(0, 147) + '...';
        }
        return result;
    }

    _parseDictOutput(output, query) {
        if (!output) return [];

        const results = [];
        const blocks = output.split(/^From\s+/m).filter(b => b.trim().length > 0);

        let index = 0;
        for (const block of blocks) {
            const trimmedBlock = block.trim();
            if (trimmedBlock.match(/^\d+\s+definitions? found/i)) {
                continue;
            }

            const colonIndex = trimmedBlock.indexOf(':');
            if (colonIndex === -1) continue;

            const dictName = trimmedBlock.substring(0, colonIndex).trim();
            const body = trimmedBlock.substring(colonIndex + 1).trim();
            if (!body) continue;

            const shortDesc = this._cleanShortDescription(body, query);

            let simpleDictName = dictName;
            const matchBracket = dictName.match(/\[(.*?)\]/);
            if (matchBracket) {
                simpleDictName = matchBracket[1];
            } else if (dictName.length > 25) {
                simpleDictName = dictName.substring(0, 22) + '...';
            }

            index++;
            const id = `dict-${query}-${index}`;
            results.push({
                id: id,
                title: `${query} (${simpleDictName})`,
                description: shortDesc,
                fullText: body,
                dictName: dictName,
            });
        }

        return results;
    }

    async getResultMetas(resultIds, cancellable) {
        const metas = [];
        for (const id of resultIds) {
            let item = this._resultsCache.get(id);
            if (!item) {
                item = {
                    id: id,
                    title: 'Definition',
                    description: '',
                };
            }
            metas.push({
                id: item.id || id,
                name: item.title || 'Definition',
                description: item.description || '',
                createIcon: (size) => new St.Icon({
                    icon_name: 'accessories-dictionary-symbolic',
                    icon_size: size,
                }),
            });
        }
        return metas;
    }

    activateResult(id, _terms) {
        const item = this._resultsCache.get(id);
        if (!item) return;

        // Copy definition text to clipboard
        try {
            const clipboard = St.Clipboard.get_default();
            clipboard.set_text(St.ClipboardType.CLIPBOARD, `${item.title}\n\n${item.fullText}`);
        } catch (e) {
            console.error('[DictSearchProvider] Error copying to clipboard:', e);
        }

        // Display full definition text in modal dialog after overview finishes hiding
        if (this._openDialogTimeoutId) {
            GLib.Source.remove(this._openDialogTimeoutId);
            this._openDialogTimeoutId = null;
        }
        this._openDialogTimeoutId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 100, () => {
            this._openDialogTimeoutId = null;
            try {
                this._closeActiveDialog();
                const dialog = new DefinitionDialog(item.title, item.fullText);
                dialog.connect('destroy', () => {
                    if (this._activeDialog === dialog)
                        this._activeDialog = null;
                });
                this._activeDialog = dialog;
                dialog.open();
            } catch (e) {
                console.error('[DictSearchProvider] Error opening definition dialog:', e);
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    filterResults(results, _maxResults) {
        return results;
    }
}

export default class DictSearchExtension extends Extension {
    enable() {
        this._provider = new DictSearchProvider(this);
        Main.overview.searchController.addProvider(this._provider);
    }

    disable() {
        if (this._provider) {
            Main.overview.searchController.removeProvider(this._provider);
            this._provider.destroy();
            this._provider = null;
        }
    }
}
