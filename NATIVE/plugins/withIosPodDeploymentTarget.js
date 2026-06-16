const { withPodfile } = require('@expo/config-plugins');

const MARKER = '# withIosPodDeploymentTarget';

module.exports = function withIosPodDeploymentTarget(config) {
  return withPodfile(config, (config) => {
    const contents = config.modResults.contents;

    if (contents.includes(MARKER)) {
      return config;
    }

    const reactNativePostInstall =
      /(\n    react_native_post_install\([\s\S]*?\n    \)\n)/;

    if (!reactNativePostInstall.test(contents)) {
      throw new Error(
        'Unable to find react_native_post_install in the generated Podfile.'
      );
    }

    const normalizeDeploymentTargets = `
    ${MARKER}
    deployment_target = podfile_properties['ios.deploymentTarget'] || '15.1'
    installer.pods_project.targets.each do |pod_target|
      pod_target.build_configurations.each do |build_configuration|
        build_configuration.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = deployment_target
      end
    end
`;

    config.modResults.contents = contents.replace(
      reactNativePostInstall,
      `$1${normalizeDeploymentTargets}`
    );

    return config;
  });
};
