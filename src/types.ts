export type AccountType = "checking" | "savings" | "credit_card";
export type TransactionType = "income" | "expense";

export interface Account {
  id: string;
  userId: string;
  name: string;
  type: AccountType;
  balance: number;
  currency: string;
  bankName: string;
  accountNumber?: string;
  limit?: number;
  dueDate?: string;
}

export interface Transaction {
  id: string;
  userId: string;
  accountId: string;
  amount: number;
  type: TransactionType;
  category: string;
  description: string;
  date: string;
  merchant?: string;
}

export interface TransferRule {
  id: string;
  userId: string;
  sourceAccountId: string;
  destinationAccountId: string;
  triggerAmount: number;
  transferAmount: number;
  active: boolean;
  description: string;
}
