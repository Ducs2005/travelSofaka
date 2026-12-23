module.exports = ({ config }) => {
  const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID?.trim();
  const googlePlugin = iosClientId
    ? [
        '@react-native-google-signin/google-signin',
        { iosUrlScheme: iosClientId.split('.').reverse().join('.') },
      ]
    : '@react-native-google-signin/google-signin';

  return {
    ...config,
    plugins: [...(config.plugins ?? []), googlePlugin],
  };
};
