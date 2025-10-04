// Hedera Event Fetcher - Alternative to getLogs for better compatibility
// Uses Hedera Mirror Node REST API to fetch contract events

import { Address, decodeEventLog, parseAbiItem } from 'viem';

const MIRROR_NODE_BASE = 'https://testnet.mirrornode.hedera.com/api/v1';

const INVESTMENT_EVENT = parseAbiItem(
  'event InvestmentMade(uint256 indexed invoiceId,address indexed investor,uint256 amount,uint256 expectedReturn,bytes32 auditTrailId)'
);

export interface HederaInvestmentEvent {
  invoiceId: number;
  investor: string;
  amount: bigint;
  expectedReturn: bigint;
  auditTrailId: string;
  transactionHash: string;
  timestamp: number;
  blockNumber: number;
}

/**
 * Fetch investment events for a specific investor using Hedera Mirror Node API
 * This is more reliable than eth_getLogs on Hedera
 */
export async function fetchInvestmentEventsFromMirror(
  contractAddress: string,
  investorAddress: string
): Promise<HederaInvestmentEvent[]> {
  try {
    console.log('🔍 Fetching investment events from Hedera Mirror Node...');
    console.log('Contract:', contractAddress);
    console.log('Investor:', investorAddress);

    // Convert addresses to Hedera format (remove 0x, lowercase)
    const cleanContract = contractAddress.toLowerCase().replace('0x', '');
    const cleanInvestor = investorAddress.toLowerCase().replace('0x', '');

    // Fetch contract results/logs from Mirror Node
    const url = `${MIRROR_NODE_BASE}/contracts/${contractAddress}/results/logs?limit=100&order=desc`;
    console.log('📡 Fetching from:', url);

    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Mirror Node API error: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    console.log('📦 Mirror Node response:', data);

    if (!data.logs || data.logs.length === 0) {
      console.log('⚠️ No logs found from Mirror Node');
      return [];
    }

    const investmentEvents: HederaInvestmentEvent[] = [];

    // Process each log
    for (const log of data.logs) {
      try {
        // Check if this is an InvestmentMade event
        // The first topic is the event signature
        const eventSignature = '0x' + log.topics[0];
        const investmentEventSignature = '0x8c5be1e5ebec7d5bd14f71427d1e84f3dd0314c0f7b2291e5b200ac8c7c3b925'; // InvestmentMade signature

        // Decode the log
        const topics = log.topics.map((t: string) => ('0x' + t) as `0x${string}`);
        const logData = '0x' + log.data as `0x${string}`;

        try {
          const decoded = decodeEventLog({
            abi: [INVESTMENT_EVENT],
            data: logData,
            topics: topics as [`0x${string}`, ...`0x${string}`[]],
          });

          if (decoded.eventName === 'InvestmentMade') {
            const args = decoded.args as any;

            // Check if this event is for the specified investor
            const eventInvestor = args.investor?.toLowerCase();
            if (eventInvestor !== investorAddress.toLowerCase()) {
              continue; // Skip events for other investors
            }

            investmentEvents.push({
              invoiceId: Number(args.invoiceId),
              investor: args.investor,
              amount: args.amount,
              expectedReturn: args.expectedReturn,
              auditTrailId: args.auditTrailId,
              transactionHash: '0x' + log.transaction_hash,
              timestamp: Number(log.timestamp.split('.')[0]), // Convert from timestamp string
              blockNumber: Number(log.block_number || 0),
            });

            console.log('✅ Found investment event:', investmentEvents[investmentEvents.length - 1]);
          }
        } catch (decodeError) {
          // This log is not an InvestmentMade event, skip it
          continue;
        }
      } catch (err) {
        console.warn('Failed to process log:', err);
        continue;
      }
    }

    console.log(`✅ Found ${investmentEvents.length} investment events from Mirror Node`);
    return investmentEvents;
  } catch (error) {
    console.error('❌ Failed to fetch events from Mirror Node:', error);
    throw error;
  }
}

/**
 * Fetch investment events using eth_getLogs (fallback method)
 * This might not work well on Hedera due to RPC limitations
 */
export async function fetchInvestmentEventsFromRPC(
  publicClient: any,
  contractAddress: Address,
  investorAddress: Address,
  fromBlock: bigint = 0n
): Promise<HederaInvestmentEvent[]> {
  try {
    console.log('🔍 Fetching investment events from RPC...');

    const logs = await publicClient.getLogs({
      address: contractAddress,
      event: INVESTMENT_EVENT,
      args: {
        investor: investorAddress,
      },
      fromBlock,
      toBlock: 'latest',
    });

    console.log(`📦 Found ${logs.length} logs from RPC`);

    const events: HederaInvestmentEvent[] = [];

    for (const log of logs) {
      const block = await publicClient.getBlock({ blockNumber: log.blockNumber });

      events.push({
        invoiceId: Number(log.args.invoiceId),
        investor: log.args.investor as string,
        amount: log.args.amount as bigint,
        expectedReturn: log.args.expectedReturn as bigint,
        auditTrailId: log.args.auditTrailId as string,
        transactionHash: log.transactionHash,
        timestamp: Number(block.timestamp),
        blockNumber: Number(log.blockNumber),
      });
    }

    console.log(`✅ Processed ${events.length} investment events from RPC`);
    return events;
  } catch (error) {
    console.error('❌ Failed to fetch events from RPC:', error);
    throw error;
  }
}

/**
 * Fetch investment events with automatic fallback
 * Tries Mirror Node first, falls back to RPC if needed
 */
export async function fetchInvestmentEvents(
  publicClient: any,
  contractAddress: string,
  investorAddress: string
): Promise<HederaInvestmentEvent[]> {
  console.log('🚀 Fetching investment events with fallback strategy...');

  // Try Mirror Node first (more reliable on Hedera)
  try {
    const mirrorEvents = await fetchInvestmentEventsFromMirror(contractAddress, investorAddress);
    if (mirrorEvents.length > 0) {
      return mirrorEvents;
    }
    console.log('⚠️ No events from Mirror Node, trying RPC...');
  } catch (mirrorError) {
    console.warn('Mirror Node fetch failed:', mirrorError);
    console.log('⚠️ Falling back to RPC method...');
  }

  // Fallback to RPC
  try {
    return await fetchInvestmentEventsFromRPC(
      publicClient,
      contractAddress as Address,
      investorAddress as Address
    );
  } catch (rpcError) {
    console.error('Both Mirror Node and RPC methods failed:', rpcError);
    return [];
  }
}
