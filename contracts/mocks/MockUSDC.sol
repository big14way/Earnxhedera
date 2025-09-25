// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title MockUSDC
 * @dev Mock USDC token for testing EarnX Protocol on Hedera Testnet
 * @notice This is a test token - DO NOT USE IN PRODUCTION
 */
contract MockUSDC {
    string public constant name = "Mock USD Coin";
    string public constant symbol = "USDC";
    uint8 public constant decimals = 6;
    
    mapping(address => uint256) private _balances;
    mapping(address => mapping(address => uint256)) private _allowances;
    
    uint256 private _totalSupply;
    
    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    event Mint(address indexed to, uint256 amount);
    
    constructor() {
        // Mint initial supply to deployer for testing
        _mint(msg.sender, 1000000 * 10**decimals); // 1M USDC
    }
    
    function totalSupply() public view returns (uint256) {
        return _totalSupply;
    }
    
    function balanceOf(address account) public view returns (uint256) {
        return _balances[account];
    }
    
    function transfer(address to, uint256 amount) public returns (bool) {
        address owner = msg.sender;
        _transfer(owner, to, amount);
        return true;
    }
    
    function allowance(address owner, address spender) public view returns (uint256) {
        return _allowances[owner][spender];
    }
    
    function approve(address spender, uint256 amount) public returns (bool) {
        address owner = msg.sender;
        _approve(owner, spender, amount);
        return true;
    }
    
    function transferFrom(address from, address to, uint256 amount) public returns (bool) {
        address spender = msg.sender;
        _spendAllowance(from, spender, amount);
        _transfer(from, to, amount);
        return true;
    }
    
    /**
     * @dev Mint tokens to any address (for testing purposes)
     * @param to Address to mint tokens to
     * @param amount Amount to mint (in USDC units, 6 decimals)
     */
    function mint(address to, uint256 amount) public {
        _mint(to, amount);
        emit Mint(to, amount);
    }
    
    /**
     * @dev Mint tokens to caller (convenience function)
     * @param amount Amount to mint (in USDC units, 6 decimals)
     */
    function mintToSelf(uint256 amount) public {
        _mint(msg.sender, amount);
        emit Mint(msg.sender, amount);
    }
    
    function _mint(address to, uint256 amount) internal {
        require(to != address(0), "MockUSDC: mint to zero address");
        
        _totalSupply += amount;
        unchecked {
            _balances[to] += amount;
        }
        emit Transfer(address(0), to, amount);
    }
    
    function _transfer(address from, address to, uint256 amount) internal {
        require(from != address(0), "MockUSDC: transfer from zero address");
        require(to != address(0), "MockUSDC: transfer to zero address");
        
        uint256 fromBalance = _balances[from];
        require(fromBalance >= amount, "MockUSDC: transfer amount exceeds balance");
        unchecked {
            _balances[from] = fromBalance - amount;
            _balances[to] += amount;
        }
        
        emit Transfer(from, to, amount);
    }
    
    function _approve(address owner, address spender, uint256 amount) internal {
        require(owner != address(0), "MockUSDC: approve from zero address");
        require(spender != address(0), "MockUSDC: approve to zero address");
        
        _allowances[owner][spender] = amount;
        emit Approval(owner, spender, amount);
    }
    
    function _spendAllowance(address owner, address spender, uint256 amount) internal {
        uint256 currentAllowance = allowance(owner, spender);
        if (currentAllowance != type(uint256).max) {
            require(currentAllowance >= amount, "MockUSDC: insufficient allowance");
            unchecked {
                _approve(owner, spender, currentAllowance - amount);
            }
        }
    }
}
