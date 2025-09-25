import { expect } from "chai";
import pkg from "hardhat";
const { ethers } = pkg;

describe("EarnXHCSVerification", function () {
    let hcsVerification;
    let mockHCS;
    let owner;
    let validator1;
    let validator2;
    let validator3;
    let supplier;
    let buyer;

    const VERIFICATION_THRESHOLD = 3;
    const VERIFICATION_WINDOW = 300; // 5 minutes
    const MIN_STAKE_AMOUNT = ethers.parseUnits("1000", 6); // 1000 USDC

    beforeEach(async function () {
        [owner, validator1, validator2, validator3, supplier, buyer] = await ethers.getSigners();

        // Deploy mock HCS
        const MockHCS = await ethers.getContractFactory("MockHederaConsensusService");
        mockHCS = await MockHCS.deploy();
        await mockHCS.waitForDeployment();

        // Deploy HCS Verification
        const EarnXHCSVerification = await ethers.getContractFactory("EarnXHCSVerification");
        hcsVerification = await EarnXHCSVerification.deploy(
            await mockHCS.getAddress(),
            owner.address,
            { value: ethers.parseEther("1.0") }
        );
        await hcsVerification.waitForDeployment();

        console.log("✅ Contracts deployed successfully");
    });

    describe("Deployment", function () {
        it("Should set the correct owner", async function () {
            expect(await hcsVerification.owner()).to.equal(owner.address);
        });

        it("Should set the correct HCS address", async function () {
            expect(await hcsVerification.hcs()).to.equal(await mockHCS.getAddress());
        });

        it("Should initialize with correct parameters", async function () {
            // Check if topics are created (they should be bytes32 values)
            const verificationTopic = await hcsVerification.verificationTopic();
            const auditTopic = await hcsVerification.auditTopic();
            const oracleTopic = await hcsVerification.oracleTopic();

            expect(verificationTopic).to.not.equal(ethers.ZeroHash);
            expect(auditTopic).to.not.equal(ethers.ZeroHash);
            expect(oracleTopic).to.not.equal(ethers.ZeroHash);
        });
    });

    describe("Validator Registration", function () {
        it("Should allow validator registration with sufficient stake", async function () {
            const stakeAmount = ethers.parseUnits("2000", 6); // 2000 USDC

            await expect(hcsVerification.connect(validator1).registerValidator(stakeAmount))
                .to.emit(hcsVerification, "ValidatorRegistered")
                .withArgs(validator1.address, stakeAmount, await ethers.provider.getBlockNumber());

            const validatorInfo = await hcsVerification.validators(validator1.address);
            expect(validatorInfo.active).to.be.true;
            expect(validatorInfo.stakeAmount).to.equal(stakeAmount);
            expect(validatorInfo.reputation).to.equal(1000); // Starting reputation
        });

        it("Should reject registration with insufficient stake", async function () {
            const insufficientStake = ethers.parseUnits("500", 6); // 500 USDC

            await expect(hcsVerification.connect(validator1).registerValidator(insufficientStake))
                .to.be.revertedWith("Insufficient stake");
        });

        it("Should reject duplicate registration", async function () {
            const stakeAmount = ethers.parseUnits("2000", 6);

            await hcsVerification.connect(validator1).registerValidator(stakeAmount);

            await expect(hcsVerification.connect(validator1).registerValidator(stakeAmount))
                .to.be.revertedWith("Already registered");
        });

        it("Should track active validators", async function () {
            const stakeAmount = ethers.parseUnits("2000", 6);

            await hcsVerification.connect(validator1).registerValidator(stakeAmount);
            await hcsVerification.connect(validator2).registerValidator(stakeAmount);

            const activeValidators = await hcsVerification.getActiveValidators();
            expect(activeValidators.length).to.equal(2);
            expect(activeValidators).to.include(validator1.address);
            expect(activeValidators).to.include(validator2.address);
        });
    });

    describe("Verification Request", function () {
        beforeEach(async function () {
            // Register validators
            const stakeAmount = ethers.parseUnits("2000", 6);
            await hcsVerification.connect(validator1).registerValidator(stakeAmount);
            await hcsVerification.connect(validator2).registerValidator(stakeAmount);
            await hcsVerification.connect(validator3).registerValidator(stakeAmount);
        });

        it("Should create verification request successfully", async function () {
            const invoiceId = 1;
            const amount = ethers.parseUnits("5000", 6); // 5000 USDC
            const commodity = "COCOA";
            const supplierCountry = "Nigeria";
            const buyerCountry = "Germany";
            const documentHashes = [
                ethers.keccak256(ethers.toUtf8Bytes("document1")),
                ethers.keccak256(ethers.toUtf8Bytes("document2"))
            ];

            await expect(hcsVerification.connect(supplier).requestVerification(
                invoiceId,
                supplier.address,
                amount,
                commodity,
                supplierCountry,
                buyerCountry,
                documentHashes,
                { value: ethers.parseEther("0.01") }
            )).to.emit(hcsVerification, "VerificationRequested");

            const request = await hcsVerification.getVerificationRequest(invoiceId);
            expect(request.invoiceId).to.equal(invoiceId);
            expect(request.supplier).to.equal(supplier.address);
            expect(request.amount).to.equal(amount);
            expect(request.commodity).to.equal(commodity);
            expect(request.status).to.equal(0); // PENDING
        });

        it("Should reject request with insufficient validators", async function () {
            // Deactivate validators to have less than threshold
            await hcsVerification.connect(validator1).deactivateValidator();
            await hcsVerification.connect(validator2).deactivateValidator();

            const invoiceId = 1;
            const amount = ethers.parseUnits("5000", 6);
            const documentHashes = [ethers.keccak256(ethers.toUtf8Bytes("document1"))];

            await expect(hcsVerification.connect(supplier).requestVerification(
                invoiceId,
                supplier.address,
                amount,
                "COCOA",
                "Nigeria",
                "Germany",
                documentHashes,
                { value: ethers.parseEther("0.01") }
            )).to.be.revertedWith("Insufficient validators");
        });

        it("Should reject request with no documents", async function () {
            const invoiceId = 1;
            const amount = ethers.parseUnits("5000", 6);
            const documentHashes = [];

            await expect(hcsVerification.connect(supplier).requestVerification(
                invoiceId,
                supplier.address,
                amount,
                "COCOA",
                "Nigeria",
                "Germany",
                documentHashes,
                { value: ethers.parseEther("0.01") }
            )).to.be.revertedWith("Documents required");
        });
    });

    describe("Consensus Messaging", function () {
        let invoiceId;

        beforeEach(async function () {
            // Register validators
            const stakeAmount = ethers.parseUnits("2000", 6);
            await hcsVerification.connect(validator1).registerValidator(stakeAmount);
            await hcsVerification.connect(validator2).registerValidator(stakeAmount);
            await hcsVerification.connect(validator3).registerValidator(stakeAmount);

            // Create verification request
            invoiceId = 1;
            const amount = ethers.parseUnits("5000", 6);
            const documentHashes = [ethers.keccak256(ethers.toUtf8Bytes("document1"))];

            await hcsVerification.connect(supplier).requestVerification(
                invoiceId,
                supplier.address,
                amount,
                "COCOA",
                "Nigeria",
                "Germany",
                documentHashes,
                { value: ethers.parseEther("0.01") }
            );
        });

        it("Should allow validators to submit consensus messages", async function () {
            const approved = true;
            const reason = "Valid trade documents";
            const evidenceHashes = [ethers.keccak256(ethers.toUtf8Bytes("evidence1"))];

            await expect(hcsVerification.connect(validator1).submitConsensusMessage(
                invoiceId,
                approved,
                reason,
                evidenceHashes,
                { value: ethers.parseEther("0.01") }
            )).to.emit(hcsVerification, "ConsensusMessageReceived");

            const request = await hcsVerification.getVerificationRequest(invoiceId);
            expect(request.positiveVotes).to.equal(1);
            expect(request.negativeVotes).to.equal(0);
        });

        it("Should reject messages from non-validators", async function () {
            const approved = true;
            const reason = "Valid trade documents";
            const evidenceHashes = [ethers.keccak256(ethers.toUtf8Bytes("evidence1"))];

            await expect(hcsVerification.connect(supplier).submitConsensusMessage(
                invoiceId,
                approved,
                reason,
                evidenceHashes,
                { value: ethers.parseEther("0.01") }
            )).to.be.revertedWith("Not an active validator");
        });

        it("Should reach consensus with majority approval", async function () {
            const approved = true;
            const reason = "Valid trade documents";
            const evidenceHashes = [ethers.keccak256(ethers.toUtf8Bytes("evidence1"))];

            // Submit 3 positive votes (majority)
            await hcsVerification.connect(validator1).submitConsensusMessage(
                invoiceId, approved, reason, evidenceHashes, { value: ethers.parseEther("0.01") }
            );
            await hcsVerification.connect(validator2).submitConsensusMessage(
                invoiceId, approved, reason, evidenceHashes, { value: ethers.parseEther("0.01") }
            );

            await expect(hcsVerification.connect(validator3).submitConsensusMessage(
                invoiceId, approved, reason, evidenceHashes, { value: ethers.parseEther("0.01") }
            )).to.emit(hcsVerification, "VerificationCompleted");

            const request = await hcsVerification.getVerificationRequest(invoiceId);
            expect(request.status).to.equal(2); // VERIFIED
        });

        it("Should reject with majority rejection", async function () {
            const evidenceHashes = [ethers.keccak256(ethers.toUtf8Bytes("evidence1"))];

            // Submit mixed votes with majority rejection
            await hcsVerification.connect(validator1).submitConsensusMessage(
                invoiceId, true, "Approved", evidenceHashes, { value: ethers.parseEther("0.01") }
            );
            await hcsVerification.connect(validator2).submitConsensusMessage(
                invoiceId, false, "Invalid documents", evidenceHashes, { value: ethers.parseEther("0.01") }
            );

            await expect(hcsVerification.connect(validator3).submitConsensusMessage(
                invoiceId, false, "Suspicious trade", evidenceHashes, { value: ethers.parseEther("0.01") }
            )).to.emit(hcsVerification, "VerificationCompleted");

            const request = await hcsVerification.getVerificationRequest(invoiceId);
            expect(request.status).to.equal(3); // REJECTED
        });
    });

    describe("Validator Reputation", function () {
        let invoiceId;

        beforeEach(async function () {
            // Register validators
            const stakeAmount = ethers.parseUnits("2000", 6);
            await hcsVerification.connect(validator1).registerValidator(stakeAmount);
            await hcsVerification.connect(validator2).registerValidator(stakeAmount);
            await hcsVerification.connect(validator3).registerValidator(stakeAmount);

            // Create verification request
            invoiceId = 1;
            const amount = ethers.parseUnits("5000", 6);
            const documentHashes = [ethers.keccak256(ethers.toUtf8Bytes("document1"))];

            await hcsVerification.connect(supplier).requestVerification(
                invoiceId,
                supplier.address,
                amount,
                "COCOA",
                "Nigeria",
                "Germany",
                documentHashes,
                { value: ethers.parseEther("0.01") }
            );
        });

        it("Should update validator reputation based on consensus outcome", async function () {
            const evidenceHashes = [ethers.keccak256(ethers.toUtf8Bytes("evidence1"))];

            // Get initial reputations
            const initialRep1 = (await hcsVerification.validators(validator1.address)).reputation;
            const initialRep2 = (await hcsVerification.validators(validator2.address)).reputation;

            // Submit votes (validator1 correct, validator2 incorrect)
            await hcsVerification.connect(validator1).submitConsensusMessage(
                invoiceId, true, "Approved", evidenceHashes, { value: ethers.parseEther("0.01") }
            );
            await hcsVerification.connect(validator2).submitConsensusMessage(
                invoiceId, false, "Rejected", evidenceHashes, { value: ethers.parseEther("0.01") }
            );
            await hcsVerification.connect(validator3).submitConsensusMessage(
                invoiceId, true, "Approved", evidenceHashes, { value: ethers.parseEther("0.01") }
            );

            // Check reputation changes
            const finalRep1 = (await hcsVerification.validators(validator1.address)).reputation;
            const finalRep2 = (await hcsVerification.validators(validator2.address)).reputation;

            expect(finalRep1).to.be.greaterThan(initialRep1); // Correct vote increases reputation
            expect(finalRep2).to.be.lessThan(initialRep2); // Incorrect vote decreases reputation
        });
    });

    describe("View Functions", function () {
        it("Should return correct active validators", async function () {
            const stakeAmount = ethers.parseUnits("2000", 6);
            await hcsVerification.connect(validator1).registerValidator(stakeAmount);
            await hcsVerification.connect(validator2).registerValidator(stakeAmount);

            const activeValidators = await hcsVerification.getActiveValidators();
            expect(activeValidators.length).to.equal(2);
        });

        it("Should return pending verifications", async function () {
            const stakeAmount = ethers.parseUnits("2000", 6);
            await hcsVerification.connect(validator1).registerValidator(stakeAmount);
            await hcsVerification.connect(validator2).registerValidator(stakeAmount);
            await hcsVerification.connect(validator3).registerValidator(stakeAmount);

            // Create verification request
            const invoiceId = 1;
            const amount = ethers.parseUnits("5000", 6);
            const documentHashes = [ethers.keccak256(ethers.toUtf8Bytes("document1"))];

            await hcsVerification.connect(supplier).requestVerification(
                invoiceId,
                supplier.address,
                amount,
                "COCOA",
                "Nigeria",
                "Germany",
                documentHashes,
                { value: ethers.parseEther("0.01") }
            );

            const pendingVerifications = await hcsVerification.getPendingVerifications();
            expect(pendingVerifications.length).to.equal(1);
            expect(pendingVerifications[0]).to.equal(invoiceId);
        });
    });
});
