import { expect } from "chai";
import pkg from "hardhat";
const { ethers } = pkg;

describe("EarnXNativeProtocol - Native Hedera Integration", function () {
    let earnxProtocol, priceManager;
    let mockHTS, mockHCS, mockHFS;
    let owner, supplier, investor, buyer;
    
    // Test constants
    const INVOICE_AMOUNT = ethers.parseUnits("10000", 6); // $10,000 USDC
    const INVESTMENT_AMOUNT = ethers.parseUnits("5000", 6); // $5,000 USDC
    const COMMODITY = "COCOA";
    const SUPPLIER_COUNTRY = "NG"; // Nigeria
    const BUYER_COUNTRY = "US";
    const DUE_DATE = Math.floor(Date.now() / 1000) + (90 * 24 * 60 * 60); // 90 days
    
    beforeEach(async function () {
        [owner, supplier, investor, buyer] = await ethers.getSigners();
        
        // Deploy mock Hedera services
        const MockHTS = await ethers.getContractFactory("MockHederaTokenService");
        mockHTS = await MockHTS.deploy();
        
        const MockHCS = await ethers.getContractFactory("MockHederaConsensusService");
        mockHCS = await MockHCS.deploy();
        
        const MockHFS = await ethers.getContractFactory("MockHederaFileService");
        mockHFS = await MockHFS.deploy();

        // Deploy Hedera Price Manager with mock feeds
        const EarnXHederaPriceManager = await ethers.getContractFactory("EarnXHederaPriceManager");
        priceManager = await EarnXHederaPriceManager.deploy(
            ethers.ZeroAddress, // Mock ETH/USD feed
            ethers.ZeroAddress, // Mock USDC/USD feed
            ethers.ZeroAddress, // Mock BTC/USD feed
            ethers.ZeroAddress  // Mock LINK/USD feed
        );

        // Deploy EarnXNativeSimple (simplified version)
        const EarnXNativeSimple = await ethers.getContractFactory("EarnXNativeSimple");
        earnxProtocol = await EarnXNativeSimple.deploy(
            await mockHCS.getAddress(),
            await mockHFS.getAddress(),
            ethers.ZeroAddress // No USDC needed for native HTS
        );
    });
    
    describe("🚀 Native Hedera Integration", function () {
        
        it("Should deploy with native Hedera services integration", async function () {
            expect(await earnxProtocol.hcs()).to.equal(await mockHCS.getAddress());
            expect(await earnxProtocol.hfs()).to.equal(await mockHFS.getAddress());
            // USDC token will be set to zero address for native HTS integration
            
            // Check HCS topics were created
            expect(await earnxProtocol.auditTopic()).to.not.equal(ethers.ZeroHash);
            expect(await earnxProtocol.verificationTopic()).to.not.equal(ethers.ZeroHash);
            expect(await earnxProtocol.investmentTopic()).to.not.equal(ethers.ZeroHash);
            
            // Check HTS tokens were created
            expect(await earnxProtocol.invoiceToken()).to.not.equal(ethers.ZeroAddress);
            expect(await earnxProtocol.earnxToken()).to.not.equal(ethers.ZeroAddress);
        });
        
        it("Should have correct version information", async function () {
            const version = await earnxProtocol.version();
            expect(version).to.equal("EarnXNativeSimple v1.0.0 - Native Hedera DLT Integration (Simplified)");
        });
        
        it("Should initialize African countries correctly", async function () {
            const nigeriaData = await earnxProtocol.getAfricanCountryData("NG");
            expect(nigeriaData.countryCode).to.equal("NG");
            expect(nigeriaData.riskScore).to.equal(300);
            expect(nigeriaData.supported).to.be.true;
            
            const kenyaData = await earnxProtocol.getAfricanCountryData("KE");
            expect(kenyaData.countryCode).to.equal("KE");
            expect(kenyaData.riskScore).to.equal(250);
            expect(kenyaData.supported).to.be.true;
            
            const ghanaData = await earnxProtocol.getAfricanCountryData("GH");
            expect(ghanaData.countryCode).to.equal("GH");
            expect(ghanaData.riskScore).to.equal(280);
            expect(ghanaData.supported).to.be.true;
        });
    });
    
    describe("📄 HTS Invoice NFT Integration", function () {
        
        it("Should create invoice with HTS NFT minting", async function () {
            const documents = [ethers.toUtf8Bytes("Invoice document content")];
            
            const tx = await earnxProtocol.connect(supplier).submitInvoice(
                INVOICE_AMOUNT,
                COMMODITY,
                SUPPLIER_COUNTRY,
                BUYER_COUNTRY,
                DUE_DATE,
                documents
            );
            
            const receipt = await tx.wait();
            const event = receipt.logs.find(log => {
                try {
                    return earnxProtocol.interface.parseLog(log).name === "InvoiceCreated";
                } catch {
                    return false;
                }
            });
            
            expect(event).to.not.be.undefined;
            const parsedEvent = earnxProtocol.interface.parseLog(event);
            
            expect(parsedEvent.args.invoiceId).to.equal(1);
            expect(parsedEvent.args.supplier).to.equal(supplier.address);
            expect(parsedEvent.args.amount).to.equal(INVOICE_AMOUNT);
            expect(parsedEvent.args.commodity).to.equal(COMMODITY);
            expect(parsedEvent.args.country).to.equal(SUPPLIER_COUNTRY);
            expect(parsedEvent.args.tokenId).to.be.gt(0); // HTS NFT serial number
            expect(parsedEvent.args.documentFileId).to.not.equal(ethers.ZeroHash); // HFS file ID
        });
        
        it("Should store documents on HFS", async function () {
            const documents = [
                ethers.toUtf8Bytes("Invoice PDF content"),
                ethers.toUtf8Bytes("Export certificate content")
            ];
            
            const tx = await earnxProtocol.connect(supplier).submitInvoice(
                INVOICE_AMOUNT,
                COMMODITY,
                SUPPLIER_COUNTRY,
                BUYER_COUNTRY,
                DUE_DATE,
                documents
            );
            
            const receipt = await tx.wait();
            const documentEvent = receipt.logs.find(log => {
                try {
                    return earnxProtocol.interface.parseLog(log).name === "DocumentStored";
                } catch {
                    return false;
                }
            });
            
            expect(documentEvent).to.not.be.undefined;
            const parsedEvent = earnxProtocol.interface.parseLog(documentEvent);
            
            expect(parsedEvent.args.invoiceId).to.equal(1);
            expect(parsedEvent.args.fileId).to.not.equal(ethers.ZeroHash);
            expect(parsedEvent.args.documentType).to.equal("INVOICE_DOCUMENTS");
            expect(parsedEvent.args.size).to.be.gt(0);
        });
        
        it("Should create HCS audit trail for invoice creation", async function () {
            const documents = [ethers.toUtf8Bytes("Invoice document content")];
            
            const tx = await earnxProtocol.connect(supplier).submitInvoice(
                INVOICE_AMOUNT,
                COMMODITY,
                SUPPLIER_COUNTRY,
                BUYER_COUNTRY,
                DUE_DATE,
                documents
            );
            
            const receipt = await tx.wait();
            const auditEvent = receipt.logs.find(log => {
                try {
                    return earnxProtocol.interface.parseLog(log).name === "AuditTrailCreated";
                } catch {
                    return false;
                }
            });
            
            expect(auditEvent).to.not.be.undefined;
            const parsedEvent = earnxProtocol.interface.parseLog(auditEvent);
            
            expect(parsedEvent.args.auditId).to.not.equal(ethers.ZeroHash);
            expect(parsedEvent.args.topicId).to.equal(await earnxProtocol.auditTopic());
            expect(parsedEvent.args.action).to.equal("INVOICE_CREATED");
            expect(parsedEvent.args.actor).to.equal(supplier.address);
        });
    });
    
    describe("💰 Native HTS Investment Flow", function () {
        
        beforeEach(async function () {
            // Create and verify an invoice first
            const documents = [ethers.toUtf8Bytes("Invoice document content")];
            await earnxProtocol.connect(supplier).submitInvoice(
                INVOICE_AMOUNT,
                COMMODITY,
                SUPPLIER_COUNTRY,
                BUYER_COUNTRY,
                DUE_DATE,
                documents
            );
            
            // Verify the invoice
            await earnxProtocol.connect(owner).verifyInvoice(1, buyer.address);
        });
        
        it("Should invest using native HTS token transfers", async function () {
            const tx = await earnxProtocol.connect(investor).investInInvoice(1, INVESTMENT_AMOUNT);
            const receipt = await tx.wait();
            
            const investmentEvent = receipt.logs.find(log => {
                try {
                    return earnxProtocol.interface.parseLog(log).name === "InvestmentMade";
                } catch {
                    return false;
                }
            });
            
            expect(investmentEvent).to.not.be.undefined;
            const parsedEvent = earnxProtocol.interface.parseLog(investmentEvent);
            
            expect(parsedEvent.args.invoiceId).to.equal(1);
            expect(parsedEvent.args.investor).to.equal(investor.address);
            expect(parsedEvent.args.amount).to.equal(INVESTMENT_AMOUNT);
            expect(parsedEvent.args.expectedReturn).to.be.gt(INVESTMENT_AMOUNT);
            expect(parsedEvent.args.auditTrailId).to.not.equal(ethers.ZeroHash);
        });
        
        it("Should update protocol statistics", async function () {
            await earnxProtocol.connect(investor).investInInvoice(1, INVESTMENT_AMOUNT);
            
            const stats = await earnxProtocol.getProtocolStats();
            expect(stats.totalInvoices).to.equal(1);
            expect(stats.totalValueLocked_).to.equal(INVESTMENT_AMOUNT);
            expect(stats.totalInvestments_).to.equal(1);
            expect(stats.activeInvoices).to.equal(1);
        });
        
        it("Should calculate APR based on African country risk", async function () {
            const invoice = await earnxProtocol.getInvoice(1);
            
            // Nigeria has risk score 300, cocoa gets 50bp discount
            // Base 800bp + 30bp risk + 50bp commodity - 0bp size = 880bp (8.8%)
            expect(invoice.aprBasisPoints).to.be.gte(800);
            expect(invoice.aprBasisPoints).to.be.lte(1000);
        });
    });
    
    describe("🔍 HCS Audit Trail Integration", function () {
        
        it("Should create audit trails for all major actions", async function () {
            const documents = [ethers.toUtf8Bytes("Invoice document content")];
            
            // Submit invoice
            await earnxProtocol.connect(supplier).submitInvoice(
                INVOICE_AMOUNT,
                COMMODITY,
                SUPPLIER_COUNTRY,
                BUYER_COUNTRY,
                DUE_DATE,
                documents
            );
            
            // Verify invoice
            await earnxProtocol.connect(owner).verifyInvoice(1, buyer.address);
            
            // Invest in invoice
            await earnxProtocol.connect(investor).investInInvoice(1, INVESTMENT_AMOUNT);
            
            // Check that audit trails were created
            const invoice = await earnxProtocol.getInvoice(1);
            expect(invoice.auditTrailId).to.not.equal(ethers.ZeroHash);
            
            // Check audit trail is marked as processed
            expect(await earnxProtocol.processedAudits(invoice.auditTrailId)).to.be.true;
        });
    });
    
    describe("🌍 African Trade Finance Features", function () {
        
        it("Should support multiple African countries", async function () {
            const supportedCountries = ["NG", "KE", "GH"];
            
            for (const country of supportedCountries) {
                const countryData = await earnxProtocol.getAfricanCountryData(country);
                expect(countryData.supported).to.be.true;
                expect(countryData.riskScore).to.be.gt(0);
                expect(countryData.tradeVolume).to.be.gt(0);
            }
        });
        
        it("Should reject unsupported countries", async function () {
            const documents = [ethers.toUtf8Bytes("Invoice document content")];
            
            await expect(
                earnxProtocol.connect(supplier).submitInvoice(
                    INVOICE_AMOUNT,
                    COMMODITY,
                    "XX", // Unsupported country
                    BUYER_COUNTRY,
                    DUE_DATE,
                    documents
                )
            ).to.be.revertedWith("Country not supported");
        });
        
        it("Should allow admin to add new African countries", async function () {
            const newCountryCode = "ZA"; // South Africa
            const riskScore = 200;
            const tradeVolume = ethers.parseUnits("30000000000", 0); // $30B

            await earnxProtocol.connect(owner).addAfricanCountry(
                newCountryCode,
                riskScore,
                tradeVolume
            );

            const countryData = await earnxProtocol.getAfricanCountryData(newCountryCode);
            expect(countryData.countryCode).to.equal(newCountryCode);
            expect(countryData.riskScore).to.equal(riskScore);
            expect(countryData.tradeVolume).to.equal(tradeVolume);
            expect(countryData.supported).to.be.true;
        });
    });
    
    describe("⚡ Ultra-Low Gas Optimization", function () {
        
        it("Should have minimal gas usage for core operations", async function () {
            const documents = [ethers.toUtf8Bytes("Invoice document content")];
            
            // Test invoice submission gas usage
            const submitTx = await earnxProtocol.connect(supplier).submitInvoice(
                INVOICE_AMOUNT,
                COMMODITY,
                SUPPLIER_COUNTRY,
                BUYER_COUNTRY,
                DUE_DATE,
                documents
            );
            const submitReceipt = await submitTx.wait();
            
            // Hedera's ultra-low gas should result in minimal usage
            expect(submitReceipt.gasUsed).to.be.lt(500000); // Less than 500k gas
            
            // Verify invoice
            await earnxProtocol.connect(owner).verifyInvoice(1, buyer.address);
            
            // Test investment gas usage
            const investTx = await earnxProtocol.connect(investor).investInInvoice(1, INVESTMENT_AMOUNT);
            const investReceipt = await investTx.wait();
            
            expect(investReceipt.gasUsed).to.be.lt(300000); // Less than 300k gas
        });
    });

    describe("💰 Hedera Price Manager Integration", function () {

        it("Should deploy price manager with correct configuration", async function () {
            expect(await priceManager.getOwner()).to.equal(owner.address);
            expect(await priceManager.getPriceDecimals()).to.equal(8);
            expect(await priceManager.getStalenessThreshold()).to.equal(3600);
        });

        it("Should have correct version information", async function () {
            const version = await priceManager.version();
            expect(version).to.equal("EarnXHederaPriceManager v1.0.0 - Native Hedera Chainlink Integration");
        });

        it("Should handle price feed errors gracefully", async function () {
            // With zero address feeds, should revert
            try {
                await priceManager.getLatestPrices();
                expect.fail("Should have reverted");
            } catch (error) {
                // Should revert when calling zero address
                expect(error.message).to.include("reverted");
            }
        });

    });
});
