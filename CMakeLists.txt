# Copyright 2026 Google LLC
#
# Licensed under the Apache License, Version 2.0 (the "License");
# you may not use this file except in compliance with the License.
# You may obtain a copy of the License at
#
#     https://www.apache.org/licenses/LICENSE-2.0
#
# Unless required by applicable law or agreed to in writing, software
# distributed under the License is distributed on an "AS IS" BASIS,
# WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
# See the License for the specific language governing permissions and
# limitations under the License.

cmake_minimum_required(VERSION 3.16)
project(dictit VERSION 1.0.0 LANGUAGES NONE)

# Installation paths
set(GNOME_EXTENSION_UUID "dictit@google.com")
set(GNOME_EXTENSION_DIR "share/gnome-shell/extensions/${GNOME_EXTENSION_UUID}")
set(APPLICATIONS_DIR "share/applications")

# Install extension files
install(FILES
    extension.js
    metadata.json
    DESTINATION ${GNOME_EXTENSION_DIR}
)

# Install desktop entry file
if(EXISTS "${CMAKE_CURRENT_SOURCE_DIR}/dict-search-provider.desktop")
    install(FILES
        dict-search-provider.desktop
        DESTINATION ${APPLICATIONS_DIR}
    )
endif()

# ==============================================================================
# CPack Packaging Configuration (.deb and .rpm)
# ==============================================================================
set(CPACK_PACKAGE_NAME "gnome-shell-extension-dictit")
set(CPACK_PACKAGE_VENDOR "Google LLC")
set(CPACK_PACKAGE_CONTACT "Google LLC <xyk@google.com>")
set(CPACK_PACKAGE_DESCRIPTION_SUMMARY "DictIt - Instant Dictionary Lookups for GNOME Shell")
set(CPACK_PACKAGE_DESCRIPTION "Extends GNOME Shell search to include definitions from the dict command-line utility.")
set(CPACK_PACKAGE_VERSION ${PROJECT_VERSION})
set(CPACK_RESOURCE_FILE_README "${CMAKE_CURRENT_SOURCE_DIR}/README.md")
set(CPACK_PACKAGE_HOMEPAGE_URL "https://github.com/google/dictit")

# DEB generator settings
set(CPACK_DEBIAN_PACKAGE_NAME "gnome-shell-extension-dictit")
set(CPACK_DEBIAN_PACKAGE_SECTION "gnome")
set(CPACK_DEBIAN_PACKAGE_DEPENDS "gnome-shell, dict, dictd, dict-gcide | dictd-dictionary")
set(CPACK_DEBIAN_PACKAGE_ARCHITECTURE "all")
set(CPACK_DEBIAN_PACKAGE_MAINTAINER "Google LLC <xyk@google.com>")

# RPM generator settings
set(CPACK_RPM_PACKAGE_NAME "gnome-shell-extension-dictit")
set(CPACK_RPM_PACKAGE_REQUIRES "gnome-shell, dictd")
set(CPACK_RPM_PACKAGE_ARCHITECTURE "noarch")
set(CPACK_RPM_PACKAGE_LICENSE "Apache-2.0")

# Enable CPack generators
set(CPACK_GENERATOR "DEB;RPM")

include(CPack)
