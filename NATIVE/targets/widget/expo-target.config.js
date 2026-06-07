/** @type {import('@bacons/apple-targets').Config} */
module.exports = {
  type: 'widget',
  name: 'AdamTasksWidget',
  deploymentTarget: '16.0',
  // Shared container so the RN app can hand task data to the widget process.
  entitlements: {
    'com.apple.security.application-groups': ['group.com.geoffreynyaga.adam'],
  },
};
