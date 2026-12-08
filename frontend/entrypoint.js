// Polyfills must load before any app code (@solana/web3.js needs them).
// Imports run in order, so these finish before expo-router evaluates the routes.
import 'fast-text-encoding';
import 'react-native-get-random-values';
import './src/polyfills/buffer';
import 'expo-router/entry';
