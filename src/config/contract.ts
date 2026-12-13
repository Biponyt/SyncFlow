// Deploy contracts/SyncFlow.sol, then paste the address below. This is the only line you need to edit.
export const SYNCFLOW_CONTRACT_ADDRESS = "0x38aac8fa248916fa9f0928aca7f8d5719ca6da3f";

export const SYNCFLOW_ABI = [
  {
    type: 'function',
    name: 'sendFunds',
    stateMutability: 'payable',
    inputs: [{ name: 'to', type: 'address' }],
    outputs: [],
  },
  {
    type: 'function',
    name: 'sendFundsWithMemo',
    stateMutability: 'payable',
    inputs: [
      { name: 'to', type: 'address' },
      { name: 'memo', type: 'string' },
    ],
    outputs: [],
  },
  {
    type: 'event',
    name: 'Transfer',
    anonymous: false,
    inputs: [
      { name: 'from', type: 'address', indexed: true },
      { name: 'to', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'timestamp', type: 'uint256', indexed: false },
      { name: 'memo', type: 'string', indexed: false },
    ],
  },
  { type: 'error', name: 'ZeroAddress', inputs: [] },
  { type: 'error', name: 'ZeroAmount', inputs: [] },
  { type: 'error', name: 'InvalidRecipient', inputs: [] },
  { type: 'error', name: 'TransferFailed', inputs: [] },
  { type: 'error', name: 'MemoTooLong', inputs: [] },
] as const;
