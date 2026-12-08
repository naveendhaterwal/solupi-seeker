import type { ImageSource } from 'expo-image';

export type ParsedUPIQR = {
  upiId: string;
  merchantName?: string;
  amount?: number;
  currency?: string;
  transactionNote?: string;
  referenceId?: string;
  rawUri: string;
  upiHandle: string;
  mc?: string;
};

export type BankConfidence = 'high' | 'medium' | 'low' | 'unknown';

export type UPIHandleMetadata = {
  handle: string;
  providerName?: string;
  bankName?: string;
  confidence: BankConfidence;
};

export type MerchantInfo = {
  id?: string;
  name?: string;
  upiId: string;
  upiHandle: string;
  providerName?: string;
  bankName?: string;
  bankConfidence?: BankConfidence;
  amount?: number;
  currency?: string;
  category?: string;
  logo?: ImageSource | number;
  initials?: string;
  verified?: boolean;
};
