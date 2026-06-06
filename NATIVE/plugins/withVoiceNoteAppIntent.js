const { withXcodeProject, IOSConfig } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const INJECT_FILES = [
  'VoiceNoteAppIntent.swift',
  'VoiceCaptureBridge.swift',
  'VoiceCaptureBridge.m',
];

// Copies all voicenote source files into the generated iOS main app target
// during prebuild and registers each in the Xcode project's Sources build
// phase. The source files live in plugins/voicenote/ (committed), not ios/,
// so they survive `expo prebuild --clean`.
module.exports = function withVoiceNoteAppIntent(config) {
  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const projectName = config.modRequest.projectName;
    const platformRoot = config.modRequest.platformProjectRoot;
    const destDir = path.join(platformRoot, projectName);
    fs.mkdirSync(destDir, { recursive: true });

    for (const filename of INJECT_FILES) {
      const src = path.join(__dirname, 'voicenote', filename);
      fs.copyFileSync(src, path.join(destDir, filename));
      if (!fileAlreadyAdded(project, filename)) {
        IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
          filepath: `${projectName}/${filename}`,
          groupName: projectName,
          project,
        });
      }
    }
    return config;
  });
};

function fileAlreadyAdded(project, filename) {
  const refs = project.pbxFileReferenceSection();
  return Object.values(refs).some(
    (ref) => ref && typeof ref === 'object' && ref.path && ref.path.includes(filename)
  );
}
