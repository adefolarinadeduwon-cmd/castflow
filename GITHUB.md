# Publishing your copy

1. Extract CastFlow-GitHub.zip. Create an empty repository on GitHub.
2. Select **uploading an existing file**. Drag the contents of the extracted folder into the upload area, including the hidden .github directory for CI. Commit the files. Uploading the ZIP alone will only store an archive.
3. For local development install Node.js 24, run npm ci and npm run build, then npm start. See README.md for pairing and device testing.
4. For Windows, macOS and Linux launcher builds use Go 1.24+, Node 24, a POSIX shell and zip. Run sh scripts/build-launchers.sh. The output directory is ../launchers. The executables require Node.js 24 and Chrome or Chromium on the target computer.
5. For Android build the android project in Android Studio. Use a signing key you control for your own releases. The iOS source requires a Mac, Xcode, XcodeGen and Apple provisioning.
6. The website directory is static. It links to the live CastFlow binaries and uses the live canonical URL. Change those links, checksums and search metadata if hosting a fork. Publish binaries as GitHub Release assets.
7. Keep .env files, private certificates, signing keys and credentials out of Git. Check third-party license requirements before distribution.
