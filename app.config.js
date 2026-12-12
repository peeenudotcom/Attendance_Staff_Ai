// Extends app.json. Android push notifications need Firebase's google-services.json. It is kept out of the
// repository: on EAS it comes from the file environment variable GOOGLE_SERVICES_JSON (eas env:create, type
// file); locally a ./google-services.json is used if present. Without it the app builds and works, but
// Android phones get no push messages (on-device reminders still work).
const fs = require('fs');

module.exports = ({ config }) => {
  const variant = process.env.APP_VARIANT || 'production';
  if (!['production', 'haazri-test'].includes(variant)) {
    throw new Error(`Unknown APP_VARIANT: ${variant}`);
  }
  const isTest = variant === 'haazri-test';
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON
    || (fs.existsSync('./google-services.json') ? './google-services.json' : undefined);
  return {
    ...config,
    ...(isTest ? { name: 'Haazri Test' } : {}),
    ios: {
      ...config.ios,
      ...(isTest ? { bundleIdentifier: 'com.tarahut.attendance.test' } : {}),
    },
    android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) },
  };
};
