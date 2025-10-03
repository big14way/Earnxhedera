import { expect } from "chai";
import pkg from "hardhat";
const { ethers } = pkg;

describe("EarnXNativeSimple with HCS Integration", function () {
    let earnxProtocol;
    let hcsVerification;
    let mockHCS;
    let mockHFS;
    let mockUSDC;
    let owner;
    let supplier;
    let validator1;
    let validator2;
    let validator3;
    let investor;

    beforeEach(async function () {
        [owner, supplier, validator1, validator2, validator3, investor] = await ethers.getSigners();

        // Deploy mock contracts
        const MockHTS = await ethers.getContractFactory("MockHederaTokenService");
        const mockHTS = await MockHTS.deploy();
        await mockHTS.waitForDeployment();

        const MockHCS = await ethers.getContractFactory("MockHederaConsensusService");
        mockHCS = await MockHCS.deploy();
        await mockHCS.waitForDeployment();

        const MockHFS = await ethers.getContractFactory("MockHederaFileService");
        mockHFS = await MockHFS.deploy();
        await mockHFS.waitForDeployment();

        const MockUSDC = await ethers.getContractFactory("MockUSDC");
        mockUSDC = await MockUSDC.deploy();
        await mockUSDC.waitForDeployment();

        // Deploy HCS Verification
        const EarnXHCSVerification = await ethers.getContractFactory("EarnXHCSVerification");
        hcsVerification = await EarnXHCSVerification.deploy(
            await mockHCS.getAddress(),
            owner.address,
            { value: ethers.parseEther("1.0") }
        );
        await hcsVerification.waitForDeployment();

        // Deploy EarnX Protocol with HCS integration
        const EarnXNativeSimple = await ethers.getContractFactory("EarnXNativeSimple");
        earnxProtocol = await EarnXNativeSimple.deploy(
            await mockHTS.getAddress(),
            await mockHCS.getAddress(),
            await mockHFS.getAddress(),
            await mockUSDC.getAddress(),
            await hcsVerification.getAddress()
        );
        await earnxProtocol.waitForDeployment();

        // Register validators
        const stakeAmount = ethers.parseUnits("2000", 6);
        await hcsVerification.connect(validator1).registerValidator(stakeAmount);
        await hcsVerification.connect(validator2).registerValidator(stakeAmount);
        await hcsVerification.connect(validator3).registerValidator(stakeAmount);

        // Add African countries for testing
        await earnxProtocol.connect(owner).addAfricanCountry("Nigeria", 250, ethers.parseUnits("1000000", 6));
        await earnxProtocol.connect(owner).addAfricanCountry("Kenya", 200, ethers.parseUnits("800000", 6));
        await earnxProtocol.connect(owner).addAfricanCountry("Ghana", 300, ethers.parseUnits("600000", 6));

        // Set protocol address in HCS verification
        await hcsVerification.connect(owner).setEarnXProtocol(await earnxProtocol.getAddress());

        console.log("✅ All contracts deployed and validators registered");
    });

    describe("Invoice Submission with HCS Verification", function () {
        it("Should submit invoice and request HCS verification", async function () {
            const amount = ethers.parseUnits("5000", 6); // 5000 USDC
            const commodity = "COCOA";
            const supplierCountry = "Nigeria";
            const buyerCountry = "Germany";
            const dueDate = Math.floor(Date.now() / 1000) + 86400 * 30; // 30 days from now
            const documents = [
                ethers.toUtf8Bytes("Invoice document"),
                ethers.toUtf8Bytes("Bill of lading"),
                ethers.toUtf8Bytes("Certificate of origin"),
                ethers.toUtf8Bytes("Quality certificate")
            ];

            // Submit invoice
            await expect(earnxProtocol.connect(supplier).submitInvoice(
                amount,
                commodity,
                supplierCountry,
                buyerCountry,
                dueDate,
                documents,
                { value: ethers.parseEther("0.02") } // Extra for HCS verification
            )).to.emit(earnxProtocol, "InvoiceCreated");

            // Check invoice status
            const invoice = await earnxProtocol.getInvoice(1);
            expect(invoice.status).to.equal(1); // HCS_VERIFICATION_REQUESTED
            expect(invoice.verificationMethod).to.equal(1); // HCS_CONSENSUS
            expect(invoice.hcsVerificationId).to.not.equal(ethers.ZeroHash);

            console.log("✅ Invoice submitted with HCS verification request");
        });

        it("Should track HCS verification status", async function () {
            // Submit invoice first
            const amount = ethers.parseUnits("5000", 6);
            const documents = [ethers.toUtf8Bytes("Document")];
            const dueDate = Math.floor(Date.now() / 1000) + 86400 * 30;

            await earnxProtocol.connect(supplier).submitInvoice(
                amount,
                "COCOA",
                "Nigeria",
                "Germany",
                dueDate,
                documents,
                { value: ethers.parseEther("0.02") }
            );

            // Check HCS verification status
            const [status, hcsRequestId] = await earnxProtocol.getHCSVerificationStatus(1);
            expect(status).to.equal(1); // HCS_VERIFICATION_REQUESTED
            expect(hcsRequestId).to.not.equal(ethers.ZeroHash);

            console.log("✅ HCS verification status tracked correctly");
        });
    });

    describe("HCS Consensus Process", function () {
        let invoiceId;

        beforeEach(async function () {
            // Submit an invoice
            const amount = ethers.parseUnits("5000", 6);
            const documents = [ethers.toUtf8Bytes("Document")];
            const dueDate = Math.floor(Date.now() / 1000) + 86400 * 30;

            await earnxProtocol.connect(supplier).submitInvoice(
                amount,
                "COCOA",
                "Nigeria",
                "Germany",
                dueDate,
                documents,
                { value: ethers.parseEther("0.02") }
            );

            invoiceId = 1;
        });

        it("Should process HCS verification result - APPROVED", async function () {
            const buyerAddress = "0x1234567890123456789012345678901234567890";

            // Simulate HCS verification approval (call from HCS verification contract)
            await expect(hcsVerification.connect(owner).processHCSVerificationResult(
                invoiceId,
                true, // approved
                buyerAddress
            )).to.emit(earnxProtocol, "InvoiceVerified");

            // Check invoice status after verification
            const invoice = await earnxProtocol.getInvoice(invoiceId);
            expect(invoice.status).to.equal(2); // VERIFIED
            expect(invoice.verified).to.be.true;
            expect(invoice.buyer).to.equal(buyerAddress);

            console.log("✅ HCS verification approval processed correctly");
        });

        it("Should process HCS verification result - REJECTED", async function () {
            // Simulate HCS verification rejection (call from HCS verification contract)
            await expect(hcsVerification.connect(owner).processHCSVerificationResult(
                invoiceId,
                false, // rejected
                ethers.ZeroAddress
            )).to.emit(earnxProtocol, "InvoiceRejected");

            // Check invoice status after rejection
            const invoice = await earnxProtocol.getInvoice(invoiceId);
            expect(invoice.status).to.equal(3); // REJECTED status (index 3 in enum)
            expect(invoice.verified).to.be.false;

            console.log("✅ HCS verification rejection processed correctly");
        });

        it("Should only allow HCS verification contract to process results", async function () {
            const buyerAddress = "0x1234567890123456789012345678901234567890";

            // Try to call from unauthorized address
            await expect(earnxProtocol.connect(supplier).processHCSVerificationResult(
                invoiceId,
                true,
                buyerAddress
            )).to.be.revertedWith("Only HCS verification contract");

            console.log("✅ Access control for HCS results working correctly");
        });
    });

    describe("Complete HCS Verification Flow", function () {
        it("Should complete full automated verification flow", async function () {
            // Step 1: Submit invoice
            const amount = ethers.parseUnits("5000", 6);
            const documents = [ethers.toUtf8Bytes("Document")];
            const dueDate = Math.floor(Date.now() / 1000) + 86400 * 30;

            await earnxProtocol.connect(supplier).submitInvoice(
                amount,
                "COCOA",
                "Nigeria",
                "Germany",
                dueDate,
                documents,
                { value: ethers.parseEther("0.02") }
            );

            const invoiceId = 1;
            console.log("✅ Step 1: Invoice submitted");

            // Step 2: Validators submit consensus messages
            const evidenceHashes = [ethers.keccak256(ethers.toUtf8Bytes("evidence"))];

            await hcsVerification.connect(validator1).submitConsensusMessage(
                invoiceId,
                true,
                "Valid trade documents",
                evidenceHashes,
                { value: ethers.parseEther("0.01") }
            );

            await hcsVerification.connect(validator2).submitConsensusMessage(
                invoiceId,
                true,
                "Verified supplier credentials",
                evidenceHashes,
                { value: ethers.parseEther("0.01") }
            );

            await hcsVerification.connect(validator3).submitConsensusMessage(
                invoiceId,
                true,
                "Trade route confirmed",
                evidenceHashes,
                { value: ethers.parseEther("0.01") }
            );

            console.log("✅ Step 2: Validators submitted consensus messages");

            // Step 3: Check HCS verification reached consensus
            const hcsRequest = await hcsVerification.getVerificationRequest(invoiceId);
            expect(hcsRequest.status).to.equal(2); // VERIFIED
            expect(hcsRequest.positiveVotes).to.equal(3);

            console.log("✅ Step 3: HCS consensus reached");

            // Step 4: Verify that automatic processing worked
            // (The consensus process should have automatically notified the main protocol)

            // Step 5: Verify final state
            const invoice = await earnxProtocol.getInvoice(invoiceId);
            expect(invoice.status).to.equal(2); // VERIFIED
            expect(invoice.verified).to.be.true;
            expect(invoice.verificationMethod).to.equal(1); // HCS_CONSENSUS
            // Note: buyer address will be set by the automatic consensus process

            console.log("✅ Step 4: Complete automated verification flow successful!");

            // Step 6: Check protocol stats
            const stats = await earnxProtocol.getProtocolStats();
            expect(stats[0]).to.equal(1); // totalInvoices
            // Note: activeInvoices might be 0 if verified invoices are not counted as active

            console.log("✅ Step 5: Protocol stats updated correctly");
        });
    });

    describe("Fallback Manual Verification", function () {
        it("Should allow manual verification as fallback", async function () {
            // Submit invoice
            const amount = ethers.parseUnits("5000", 6);
            const documents = [ethers.toUtf8Bytes("Document")];
            const dueDate = Math.floor(Date.now() / 1000) + 86400 * 30;

            await earnxProtocol.connect(supplier).submitInvoice(
                amount,
                "COCOA",
                "Nigeria",
                "Germany",
                dueDate,
                documents,
                { value: ethers.parseEther("0.02") }
            );

            const invoiceId = 1;
            const buyerAddress = "0x1234567890123456789012345678901234567890";

            // Use manual verification as fallback
            await expect(earnxProtocol.connect(owner).verifyInvoiceManual(
                invoiceId,
                buyerAddress
            )).to.emit(earnxProtocol, "InvoiceVerified");

            // Check verification method
            const invoice = await earnxProtocol.getInvoice(invoiceId);
            expect(invoice.status).to.equal(2); // VERIFIED
            expect(invoice.verified).to.be.true;
            expect(invoice.verificationMethod).to.equal(0); // MANUAL_ADMIN

            console.log("✅ Manual verification fallback working correctly");
        });
    });

    describe("Integration Tests", function () {
        it("Should maintain compatibility with existing functionality", async function () {
            // Test that existing functions still work
            const stats = await earnxProtocol.getProtocolStats();
            expect(stats.length).to.equal(4);

            // Test African countries are initialized
            const nigeriaData = await earnxProtocol.africanCountries("Nigeria");
            expect(nigeriaData.supported).to.be.true;

            console.log("✅ Backward compatibility maintained");
        });

        it("Should handle multiple invoices with different verification methods", async function () {
            // Submit first invoice (HCS verification)
            const amount1 = ethers.parseUnits("3000", 6);
            const documents = [ethers.toUtf8Bytes("Document")];
            const dueDate = Math.floor(Date.now() / 1000) + 86400 * 30;

            await earnxProtocol.connect(supplier).submitInvoice(
                amount1,
                "COCOA",
                "Nigeria",
                "Germany",
                dueDate,
                documents,
                { value: ethers.parseEther("0.02") }
            );

            // Submit second invoice (will also use HCS)
            const amount2 = ethers.parseUnits("7000", 6);
            await earnxProtocol.connect(supplier).submitInvoice(
                amount2,
                "COFFEE",
                "Kenya",
                "USA",
                dueDate,
                documents,
                { value: ethers.parseEther("0.02") }
            );

            // Verify first invoice manually
            await earnxProtocol.connect(owner).verifyInvoiceManual(
                1,
                "0x1234567890123456789012345678901234567890"
            );

            // Process HCS verification for second invoice (via HCS verification contract)
            await hcsVerification.connect(owner).processHCSVerificationResult(
                2,
                true,
                "0x2345678901234567890123456789012345678901"
            );

            // Check both invoices
            const invoice1 = await earnxProtocol.getInvoice(1);
            const invoice2 = await earnxProtocol.getInvoice(2);

            expect(invoice1.verificationMethod).to.equal(0); // MANUAL_ADMIN
            expect(invoice2.verificationMethod).to.equal(1); // HCS_CONSENSUS
            expect(invoice1.verified).to.be.true;
            expect(invoice2.verified).to.be.true;

            console.log("✅ Multiple verification methods working correctly");
        });
    });
});
