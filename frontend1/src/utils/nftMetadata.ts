// NFT Metadata Utility for Hedera HTS NFTs
// Handles metadata generation and parsing for Invoice NFTs on Hedera

export interface InvoiceNFTMetadata {
  // Standard NFT Metadata (OpenSea compatible)
  name: string;
  description: string;
  image: string;
  external_url: string;
  attributes: Array<{
    trait_type: string;
    value: string | number;
    display_type?: string;
  }>;

  // EarnX-specific metadata
  earnx_data: {
    invoiceId: string;
    tokenId: string;
    serialNumber: string;
    verificationId: string;
    availableForInvestment: boolean;
    protocol: string;
    network: string;
  };
}

export interface ParsedNFT {
  // NFT Identity
  tokenId: string;
  serialNumber: string;
  fullId: string; // format: tokenId.serialNumber

  // Metadata
  name: string;
  description: string;
  image: string;

  // Invoice Data (extracted from attributes)
  invoiceId: string;
  amount: string;
  commodity: string;
  supplierCountry: string;
  buyerCountry: string;
  dueDate: string;
  apr: string;
  riskScore: string;

  // Status
  verified: boolean;
  availableForInvestment: boolean;
  status: string;

  // Blockchain Data
  transactionId: string;
  hashScanUrl: string;
  hashScanNftUrl: string;

  // Timestamps
  createdAt: string;
}

/**
 * Generate NFT metadata for an invoice
 */
export function generateInvoiceNFTMetadata(invoice: {
  id: number;
  amount: string;
  commodity: string;
  supplierCountry: string;
  buyerCountry: string;
  dueDate: number;
  aprBasisPoints: number;
  verified: boolean;
  status: number;
  tokenId: string;
  serialNumber?: number;
  createdAt: number;
}): InvoiceNFTMetadata {
  const apr = (invoice.aprBasisPoints / 100).toFixed(2);
  const dueDate = new Date(invoice.dueDate * 1000).toLocaleDateString();
  const statusMap = ['Pending', 'HCS Verification', 'Verified', 'Rejected', 'Funded', 'Paid', 'Defaulted'];
  const status = statusMap[invoice.status] || 'Unknown';

  // Generate visual representation
  const image = generateInvoiceImage(invoice);

  return {
    name: `EarnX Invoice #${invoice.id} - ${invoice.commodity}`,
    description: `African Trade Finance Invoice NFT representing ${invoice.amount} USDC worth of ${invoice.commodity} trade from ${invoice.supplierCountry} to ${invoice.buyerCountry}. Due: ${dueDate}. APR: ${apr}%. Status: ${status}.`,
    image,
    external_url: `https://earnx.finance/invoice/${invoice.id}`,
    attributes: [
      {
        trait_type: 'Invoice ID',
        value: invoice.id,
      },
      {
        trait_type: 'Amount',
        value: `${invoice.amount} USDC`,
      },
      {
        trait_type: 'Commodity',
        value: invoice.commodity,
      },
      {
        trait_type: 'Supplier Country',
        value: getCountryName(invoice.supplierCountry),
      },
      {
        trait_type: 'Buyer Country',
        value: getCountryName(invoice.buyerCountry),
      },
      {
        trait_type: 'APR',
        value: `${apr}%`,
        display_type: 'boost_percentage',
      },
      {
        trait_type: 'Due Date',
        value: dueDate,
      },
      {
        trait_type: 'Status',
        value: status,
      },
      {
        trait_type: 'Verified',
        value: invoice.verified ? 'Yes' : 'No',
      },
      {
        trait_type: 'Blockchain',
        value: 'Hedera',
      },
      {
        trait_type: 'Created',
        value: new Date(invoice.createdAt * 1000).toISOString(),
      },
    ],
    earnx_data: {
      invoiceId: invoice.id.toString(),
      tokenId: invoice.tokenId,
      serialNumber: invoice.serialNumber?.toString() || '0',
      verificationId: invoice.verified ? 'verified' : 'pending',
      availableForInvestment: invoice.verified && invoice.status === 2,
      protocol: 'EarnX v1',
      network: 'hedera-testnet',
    },
  };
}

/**
 * Parse HTS NFT data into standardized format
 */
export function parseHederaNFT(
  tokenId: string,
  serialNumber: string,
  metadata?: string,
  invoiceData?: any
): ParsedNFT {
  let parsedMetadata: InvoiceNFTMetadata | null = null;

  // Try to parse metadata if provided
  if (metadata) {
    try {
      // Metadata could be base64 encoded or direct JSON
      const decoded = isBase64(metadata)
        ? atob(metadata)
        : metadata;
      parsedMetadata = JSON.parse(decoded);
    } catch (error) {
      console.warn('Failed to parse NFT metadata:', error);
    }
  }

  // If we have invoice data, generate metadata from it
  if (!parsedMetadata && invoiceData) {
    parsedMetadata = generateInvoiceNFTMetadata(invoiceData);
  }

  const fullId = `${tokenId}.${serialNumber}`;
  const hashScanNftUrl = `https://hashscan.io/testnet/token/${tokenId}/${serialNumber}`;
  const hashScanTokenUrl = `https://hashscan.io/testnet/token/${tokenId}`;

  return {
    tokenId,
    serialNumber,
    fullId,
    name: parsedMetadata?.name || `EarnX Invoice NFT #${serialNumber}`,
    description: parsedMetadata?.description || 'African Trade Finance Invoice NFT',
    image: parsedMetadata?.image || generateDefaultImage(fullId),
    invoiceId: parsedMetadata?.earnx_data?.invoiceId || serialNumber,
    amount: getAttributeValue(parsedMetadata, 'Amount') || '0',
    commodity: getAttributeValue(parsedMetadata, 'Commodity') || 'Unknown',
    supplierCountry: getAttributeValue(parsedMetadata, 'Supplier Country') || '',
    buyerCountry: getAttributeValue(parsedMetadata, 'Buyer Country') || '',
    dueDate: getAttributeValue(parsedMetadata, 'Due Date') || '',
    apr: getAttributeValue(parsedMetadata, 'APR') || '0%',
    riskScore: getAttributeValue(parsedMetadata, 'Risk Score') || 'N/A',
    verified: getAttributeValue(parsedMetadata, 'Verified') === 'Yes',
    availableForInvestment: parsedMetadata?.earnx_data?.availableForInvestment || false,
    status: getAttributeValue(parsedMetadata, 'Status') || 'Unknown',
    transactionId: '', // To be filled from transaction data
    hashScanUrl: hashScanTokenUrl,
    hashScanNftUrl,
    createdAt: getAttributeValue(parsedMetadata, 'Created') || new Date().toISOString(),
  };
}

/**
 * Generate SVG image for invoice (visual representation)
 */
function generateInvoiceImage(invoice: {
  id: number;
  commodity: string;
  amount: string;
  supplierCountry: string;
  buyerCountry: string;
  verified: boolean;
}): string {
  const verifiedBadge = invoice.verified
    ? '<circle cx="340" cy="60" r="30" fill="#10b981"/><text x="340" y="70" text-anchor="middle" fill="white" font-size="24">✓</text>'
    : '<circle cx="340" cy="60" r="30" fill="#f59e0b"/><text x="340" y="70" text-anchor="middle" fill="white" font-size="24">⏳</text>';

  const countryEmojis: Record<string, string> = {
    NG: '🇳🇬',
    KE: '🇰🇪',
    GH: '🇬🇭',
    ET: '🇪🇹',
    ZA: '🇿🇦',
    US: '🇺🇸',
    GB: '🇬🇧',
    CN: '🇨🇳',
  };

  const svg = `
    <svg width="400" height="500" xmlns="http://www.w3.org/2000/svg">
      <!-- Background gradient -->
      <defs>
        <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" style="stop-color:#2563eb;stop-opacity:1" />
          <stop offset="100%" style="stop-color:#059669;stop-opacity:1" />
        </linearGradient>
      </defs>

      <!-- Main background -->
      <rect width="400" height="500" fill="url(#bg)"/>

      <!-- Card -->
      <rect x="20" y="20" width="360" height="460" rx="20" fill="white" opacity="0.95"/>

      <!-- Header -->
      <text x="200" y="60" text-anchor="middle" font-family="Arial, sans-serif" font-size="24" font-weight="bold" fill="#1e293b">
        Invoice #${invoice.id}
      </text>

      <!-- Verified badge -->
      ${verifiedBadge}

      <!-- Commodity -->
      <text x="200" y="120" text-anchor="middle" font-family="Arial, sans-serif" font-size="32" font-weight="bold" fill="#2563eb">
        ${invoice.commodity}
      </text>

      <!-- Amount -->
      <rect x="60" y="150" width="280" height="80" rx="10" fill="#eff6ff"/>
      <text x="200" y="180" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" fill="#64748b">
        Invoice Amount
      </text>
      <text x="200" y="215" text-anchor="middle" font-family="Arial, sans-serif" font-size="32" font-weight="bold" fill="#059669">
        ${invoice.amount} USDC
      </text>

      <!-- Trade Route -->
      <text x="200" y="270" text-anchor="middle" font-family="Arial, sans-serif" font-size="16" fill="#64748b">
        Trade Route
      </text>
      <text x="100" y="310" text-anchor="middle" font-family="Arial, sans-serif" font-size="40">
        ${countryEmojis[invoice.supplierCountry] || '🌍'}
      </text>
      <text x="200" y="310" text-anchor="middle" font-family="Arial, sans-serif" font-size="30" fill="#94a3b8">
        →
      </text>
      <text x="300" y="310" text-anchor="middle" font-family="Arial, sans-serif" font-size="40">
        ${countryEmojis[invoice.buyerCountry] || '🌎'}
      </text>

      <!-- Footer -->
      <text x="200" y="420" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="#94a3b8">
        Powered by EarnX Protocol
      </text>
      <text x="200" y="450" text-anchor="middle" font-family="Arial, sans-serif" font-size="14" fill="#94a3b8">
        Hedera Network
      </text>
    </svg>
  `;

  // Convert SVG to base64 data URI
  const encoded = btoa(unescape(encodeURIComponent(svg)));
  return `data:image/svg+xml;base64,${encoded}`;
}

/**
 * Generate default placeholder image
 */
function generateDefaultImage(nftId: string): string {
  const svg = `
    <svg width="400" height="400" xmlns="http://www.w3.org/2000/svg">
      <rect width="400" height="400" fill="#e2e8f0"/>
      <text x="200" y="200" text-anchor="middle" font-family="Arial" font-size="24" fill="#64748b">
        EarnX NFT
      </text>
      <text x="200" y="240" text-anchor="middle" font-family="Arial" font-size="16" fill="#94a3b8">
        ${nftId}
      </text>
    </svg>
  `;
  const encoded = btoa(unescape(encodeURIComponent(svg)));
  return `data:image/svg+xml;base64,${encoded}`;
}

/**
 * Get attribute value from metadata
 */
function getAttributeValue(metadata: InvoiceNFTMetadata | null, traitType: string): string {
  if (!metadata || !metadata.attributes) return '';
  const attr = metadata.attributes.find(a => a.trait_type === traitType);
  return attr ? String(attr.value) : '';
}

/**
 * Check if string is base64 encoded
 */
function isBase64(str: string): boolean {
  try {
    return btoa(atob(str)) === str;
  } catch (err) {
    return false;
  }
}

/**
 * Get full country name from code
 */
function getCountryName(code: string): string {
  const countries: Record<string, string> = {
    NG: 'Nigeria',
    KE: 'Kenya',
    GH: 'Ghana',
    ET: 'Ethiopia',
    ZA: 'South Africa',
    US: 'United States',
    GB: 'United Kingdom',
    CN: 'China',
  };
  return countries[code] || code;
}

/**
 * Fetch NFT metadata from Hedera Mirror Node
 */
export async function fetchNFTMetadataFromMirror(
  tokenId: string,
  serialNumber: string
): Promise<ParsedNFT | null> {
  try {
    const url = `https://testnet.mirrornode.hedera.com/api/v1/tokens/${tokenId}/nfts/${serialNumber}`;
    const response = await fetch(url);

    if (!response.ok) {
      throw new Error(`Mirror node request failed: ${response.status}`);
    }

    const data = await response.json();
    const metadata = data.metadata;

    return parseHederaNFT(tokenId, serialNumber, metadata);
  } catch (error) {
    console.error('Failed to fetch NFT metadata from mirror node:', error);
    return null;
  }
}
