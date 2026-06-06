const { withXcodeProject, IOSConfig } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const SWIFT_FILENAME = 'VoiceNoteAppIntent.swift';

// Copies plugins/voicenote/VoiceNoteAppIntent.swift into the generated iOS main
// app target during prebuild and registers it in the Xcode project's Sources
// build phase. Keeping the Swift in plugins/ (not ios/) means it survives
// `expo prebuild --clean` and is the committed source of truth.
module.exports = function withVoiceNoteAppIntent(config) {
  return withXcodeProject(config, (config) => {
    const project = config.modResults;
    const projectName = config.modRequest.projectName;
    const platformRoot = config.modRequest.platformProjectRoot;

    const src = path.join(__dirname, 'voicenote', SWIFT_FILENAME);
    const destDir = path.join(platformRoot, projectName);
    fs.mkdirSync(destDir, { recursive: true });
    fs.copyFileSync(src, path.join(destDir, SWIFT_FILENAME));

    if (!fileAlreadyAdded(project, SWIFT_FILENAME)) {
      IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath: `${projectName}/${SWIFT_FILENAME}`,
        groupName: projectName,
        project,
      });
    }
    return config;
  });
};

// Guard against duplicate file references on a non-clean prebuild.
function fileAlreadyAdded(project, filename) {
  const refs = project.pbxFileReferenceSection();
  return Object.values(refs).some(
    (ref) => ref && typeof ref === 'object' && ref.path && ref.path.includes(filename)
  );
}
