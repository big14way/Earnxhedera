// Generate proper JSON ABI files for frontend
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function generateABIs() {
  console.log('🔧 Generating Frontend ABI Files...');
  
  try {
    // Get contract artifacts
    const artifactsPath = path.join(__dirname, '../artifacts/contracts');
    const frontendABIPath = path.join(__dirname, '../frontend1/src/abis');
    
    // Ensure frontend ABI directory exists
    if (!fs.existsSync(frontendABIPath)) {
      fs.mkdirSync(frontendABIPath, { recursive: true });
    }
    
    // Contract mappings
    const contracts = [
      {
        name: 'EarnXNativeSimple',
        artifactPath: 'EarnXNativeSimple.sol/EarnXNativeSimple.json'
      },
      {
        name: 'EarnXHCSVerification', 
        artifactPath: 'EarnXHCSVerification.sol/EarnXHCSVerification.json'
      },
      {
        name: 'EarnXPythPriceManager',
        artifactPath: 'EarnXPythPriceManager.sol/EarnXPythPriceManager.json'
      },
      {
        name: 'MockUSDC',
        artifactPath: 'mocks/MockUSDC.sol/MockUSDC.json'
      }
    ];
    
    for (const contract of contracts) {
      const artifactFullPath = path.join(artifactsPath, contract.artifactPath);
      const outputPath = path.join(frontendABIPath, `${contract.name}.json`);
      
      if (fs.existsSync(artifactFullPath)) {
        // Read the artifact
        const artifact = JSON.parse(fs.readFileSync(artifactFullPath, 'utf8'));
        
        // Extract just the ABI
        const abi = artifact.abi;
        
        // Write the ABI to frontend
        fs.writeFileSync(outputPath, JSON.stringify(abi, null, 2));
        console.log(`✅ Generated ABI for ${contract.name}`);
      } else {
        console.log(`❌ Artifact not found: ${artifactFullPath}`);
      }
    }
    
    console.log('🎉 Frontend ABI generation complete!');
    
  } catch (error) {
    console.error('❌ Error generating ABIs:', error);
    process.exit(1);
  }
}

generateABIs().catch(console.error);
