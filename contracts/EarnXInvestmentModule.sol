// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

import "./MockUSDC.sol";

/**
 * @title EarnXInvestmentModule
 * @notice Handles investment management and fund distribution for African trade finance on Hedera DLT
 */
contract EarnXInvestmentModule {
    
    // ============ STATE VARIABLES ============
    MockUSDC public immutable usdcToken;
    address public coreContract;
    
    // Investment tracking
    mapping(uint256 => mapping(address => uint256)) public investments;
    mapping(uint256 => address[]) public invoiceInvestors;
    mapping(uint256 => uint256) public totalInvestments;
    mapping(address => uint256[]) public investorInvoices;
    
    // ============ EVENTS ============
    event InvestmentMade(uint256 indexed invoiceId, address indexed investor, uint256 amount, uint256 totalFunding);
    event InvestmentRefunded(uint256 indexed invoiceId, address indexed investor, uint256 amount);
    event ReturnsDistributed(uint256 indexed invoiceId, uint256 totalAmount, uint256 profit);
    event FundsTransferred(uint256 indexed invoiceId, address indexed supplier, uint256 amount);
    
    // ============ MODIFIERS ============
    modifier onlyCoreContract() {
        require(msg.sender == coreContract, "Only core contract");
        _;
    }
    
    // ============ CONSTRUCTOR ============
    constructor(address _usdcToken) {
        usdcToken = MockUSDC(_usdcToken);
    }
    
    function setCoreContract(address _coreContract) external {
        require(coreContract == address(0), "Core contract already set");
        coreContract = _coreContract;
    }
    
    // ============ INVESTMENT FUNCTIONS ============
    function makeInvestment(
        uint256 invoiceId,
        address investor,
        uint256 amount,
        uint256 targetFunding,
        uint256 currentFunding,
        address supplier
    ) external onlyCoreContract returns (uint256) {
        require(amount > 0, "Investment amount must be positive");
        require(currentFunding + amount <= targetFunding, "Investment exceeds target");
        require(investor != supplier, "Supplier cannot invest in own invoice");
        
        // Track investment
        if (investments[invoiceId][investor] == 0) {
            invoiceInvestors[invoiceId].push(investor);
            investorInvoices[investor].push(invoiceId);
        }
        
        investments[invoiceId][investor] += amount;
        totalInvestments[invoiceId] += amount;
        
        uint256 newTotalFunding = currentFunding + amount;
        
        emit InvestmentMade(invoiceId, investor, amount, newTotalFunding);
        
        return newTotalFunding;
    }
    
    // ============ FUND TRANSFER ============
    function transferFundsToSupplier(
        uint256 invoiceId,
        address supplier,
        uint256 amount
    ) external onlyCoreContract returns (bool) {
        require(amount > 0, "Transfer amount must be positive");
        require(supplier != address(0), "Invalid supplier address");
        require(usdcToken.balanceOf(address(this)) >= amount, "Insufficient contract balance");
        
        bool success = usdcToken.transfer(supplier, amount);
        require(success, "Transfer to supplier failed");
        
        emit FundsTransferred(invoiceId, supplier, amount);
        
        return true;
    }
    
    // ============ REPAYMENT & YIELD DISTRIBUTION ============
    function processRepayment(
        uint256 invoiceId,
        address buyer,
        uint256 repaymentAmount,
        uint256 principalAmount
    ) external onlyCoreContract returns (uint256) {
        require(repaymentAmount >= principalAmount, "Repayment less than principal");
        
        // Transfer repayment from buyer
        require(
            usdcToken.transferFrom(buyer, address(this), repaymentAmount),
            "Repayment transfer failed"
        );
        
        uint256 profit = repaymentAmount - principalAmount;
        
        // Distribute returns to investors
        address[] memory investors = invoiceInvestors[invoiceId];
        uint256 totalInvested = totalInvestments[invoiceId];
        
        for (uint256 i = 0; i < investors.length; i++) {
            address investor = investors[i];
            uint256 investorAmount = investments[invoiceId][investor];
            
            if (investorAmount > 0) {
                // Calculate investor's share of profit
                uint256 investorProfit = (profit * investorAmount) / totalInvested;
                uint256 totalReturn = investorAmount + investorProfit;
                
                // Transfer returns to investor
                require(
                    usdcToken.transfer(investor, totalReturn),
                    "Return transfer failed"
                );
            }
        }
        
        emit ReturnsDistributed(invoiceId, repaymentAmount, profit);
        
        return profit;
    }
    
    // ============ REFUND FUNCTIONS ============
    function refundInvestors(uint256 invoiceId) external onlyCoreContract {
        address[] memory investors = invoiceInvestors[invoiceId];
        
        for (uint256 i = 0; i < investors.length; i++) {
            address investor = investors[i];
            uint256 amount = investments[invoiceId][investor];
            
            if (amount > 0) {
                investments[invoiceId][investor] = 0;
                require(
                    usdcToken.transfer(investor, amount),
                    "Refund transfer failed"
                );
                
                emit InvestmentRefunded(invoiceId, investor, amount);
            }
        }
        
        totalInvestments[invoiceId] = 0;
    }
    
    // ============ VIEW FUNCTIONS ============
    function getInvestmentInfo(uint256 invoiceId) external view returns (
        uint256 totalInvested,
        uint256 numInvestors,
        address[] memory investors
    ) {
        return (
            totalInvestments[invoiceId],
            invoiceInvestors[invoiceId].length,
            invoiceInvestors[invoiceId]
        );
    }
    
    function getInvestorData(address investor, uint256 invoiceId) external view returns (uint256) {
        return investments[invoiceId][investor];
    }
    
    function getInvestorInvoices(address investor) external view returns (uint256[] memory) {
        return investorInvoices[investor];
    }
    
    function getInvoiceInvestors(uint256 invoiceId) external view returns (address[] memory) {
        return invoiceInvestors[invoiceId];
    }
    
    function getTotalInvestment(uint256 invoiceId) external view returns (uint256) {
        return totalInvestments[invoiceId];
    }
    
    function getContractBalance() external view returns (uint256) {
        return usdcToken.balanceOf(address(this));
    }
    
    // ============ UTILITY FUNCTIONS ============
    function hasInvested(address investor, uint256 invoiceId) external view returns (bool) {
        return investments[invoiceId][investor] > 0;
    }
    
    function getInvestorCount(uint256 invoiceId) external view returns (uint256) {
        return invoiceInvestors[invoiceId].length;
    }
    
    function calculateReturns(
        uint256 invoiceId,
        address investor,
        uint256 totalProfit
    ) external view returns (uint256) {
        uint256 investorAmount = investments[invoiceId][investor];
        uint256 totalInvested = totalInvestments[invoiceId];
        
        if (investorAmount == 0 || totalInvested == 0) {
            return 0;
        }
        
        uint256 investorProfit = (totalProfit * investorAmount) / totalInvested;
        return investorAmount + investorProfit;
    }
    
    // ============ EMERGENCY FUNCTIONS ============
    function emergencyWithdraw(address token, uint256 amount) external onlyCoreContract {
        require(token != address(0), "Invalid token address");
        MockUSDC tokenContract = MockUSDC(token);
        require(tokenContract.transfer(coreContract, amount), "Emergency withdrawal failed");
    }
    
    // ============ VERSION INFO ============
    function version() external pure returns (string memory) {
        return "EarnXInvestmentModule v1.0.0 - Hedera DLT";
    }
    
    function getModuleInfo() external view returns (
        string memory name,
        string memory version_,
        address usdcAddress,
        address coreAddress,
        uint256 contractBalance
    ) {
        return (
            "EarnX Investment Module",
            this.version(),
            address(usdcToken),
            coreContract,
            usdcToken.balanceOf(address(this))
        );
    }
}
