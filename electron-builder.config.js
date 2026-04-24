/** @type {import('electron-builder').Configuration} */
module.exports = {
  appId: 'com.intentos.app',
  productName: 'INTENT OS',
  copyright: 'Copyright © 2024 INTENT OS',

  directories: {
    output: 'release',
    buildResources: 'assets',
  },

  files: [
    'dist/**/*',
    'package.json',
  ],

  extraMetadata: {
    main: 'dist/main/index.js',
  },

  win: {
    target: [
      {
        target: 'nsis',
        arch: ['x64'],
      },
    ],
    icon: 'assets/icon.ico',
  },

  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    shortcutName: 'INTENT OS',
    installerIcon: 'assets/icon.ico',
    uninstallerIcon: 'assets/icon.ico',
  },
}
