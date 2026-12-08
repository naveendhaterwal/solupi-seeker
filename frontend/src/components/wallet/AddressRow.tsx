import { DetailRow } from '../lists/DetailRow';
import { shortAddress } from '@/lib/format';

/** Wallet address / .sol name with copy. Shortens long addresses, copies the full value. */
export function AddressRow({ label, address, short = true }: { label: string; address: string; short?: boolean }) {
  return <DetailRow label={label} value={short ? shortAddress(address) : address} copyable copyValue={address} />;
}
