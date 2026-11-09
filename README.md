# DictIt

A GNOME Shell extension that integrates dictionary lookups directly into the GNOME Shell overview search bar.

## Features
- **List View Integration**: Shows clean, readable definitions right in the overview search list.
- **Full Definition Modal**: Click or press Enter on any result to open a scrollable full-text modal window.
- **Copy to Clipboard**: Quick Copy button inside the definition modal.

## Screenshots

![GNOME Shell overview search for "serendipity" showing a DictIt result with a short WordNet definition](docs/images/search-results.png)

![DictIt full definition dialog for "serendipity" from WordNet with Copy and Close buttons](docs/images/definition-dialog.png)

## Dependencies

This extension requires the `dict` command-line client and a local `dictd`
dictionary server with at least one dictionary database. For privacy, DictIt
only queries the dictd server on `localhost`; search terms are never sent to a
remote dictionary server.

### Installing `dict` and `dictd`

- **Debian / Ubuntu / Linux Mint**:
  ```bash
  sudo apt install dict dictd dict-gcide dict-wn
  ```
- **Fedora / RHEL**:
  ```bash
  sudo dnf install dictd
  sudo systemctl enable --now dictd
  ```
- **Arch Linux**:
  ```bash
  sudo pacman -S dictd
  sudo systemctl enable --now dictd
  ```
- **openSUSE**:
  ```bash
  sudo zypper install dict
  ```

## Local Installation

```bash
mkdir -p ~/.local/share/gnome-shell/extensions/dictit@google.com
cp extension.js metadata.json ~/.local/share/gnome-shell/extensions/dictit@google.com/
gnome-extensions enable dictit@google.com
```

## Building System Packages (`.deb` & `.rpm`)

This project uses CMake and CPack to generate native Linux system packages.

```bash
# Create build directory
mkdir -p build && cd build

# Configure CMake
cmake ..

# Generate Debian/Ubuntu (.deb) package
cpack -G DEB

# Generate Fedora/RHEL (.rpm) package
cpack -G RPM
```

### Installing Generated Packages

- **Debian / Ubuntu**:
  ```bash
  sudo dpkg -i gnome-shell-extension-dictit-1.0.0-Linux.deb
  ```
- **Fedora / RHEL**:
  ```bash
  sudo rpm -i gnome-shell-extension-dictit-1.0.0-Linux.rpm
  ```

## Security / Vulnerability Rewards Program

Eligibility for the [Google Open Source Software Vulnerability Rewards Program](https://bughunters.google.com/open-source-security) is determined by the [Google Open Source Software Vulnerability Reward Program Rules](https://bughunters.google.com/about/rules/open-source/google-open-source-software-vulnerability-reward-program-rules).
