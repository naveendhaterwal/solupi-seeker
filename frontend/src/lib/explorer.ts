import { Linking } from 'react-native';
import { NETWORK } from '@/data/mock';

export function explorerTxUrl(signature: string) {
  return `https://explorer.solana.com/tx/${signature}?cluster=${NETWORK.toLowerCase()}`;
}

export function explorerAddressUrl(address: string) {
  return `https://explorer.solana.com/address/${address}?cluster=${NETWORK.toLowerCase()}`;
}

export function openExplorer(url: string) {
  Linking.openURL(url).catch(() => {});
}
