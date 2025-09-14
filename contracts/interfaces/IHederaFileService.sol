// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.19;

/**
 * @title IHederaFileService
 * @notice Interface for Hedera File Service (HFS) integration
 * @dev HFS provides decentralized file storage with enterprise security
 */
interface IHederaFileService {
    
    // ============ EVENTS ============
    
    event FileCreated(
        bytes32 indexed fileId,
        address indexed creator,
        string memo,
        uint256 size,
        uint256 timestamp
    );
    
    event FileUpdated(
        bytes32 indexed fileId,
        address indexed updater,
        uint256 newSize,
        uint256 timestamp
    );
    
    event FileDeleted(
        bytes32 indexed fileId,
        address indexed deleter,
        uint256 timestamp
    );
    
    event FileAccessed(
        bytes32 indexed fileId,
        address indexed accessor,
        uint256 timestamp
    );
    
    // ============ STRUCTS ============
    
    struct FileInfo {
        bytes32 fileId;
        string memo;
        uint256 size;
        address[] keys;
        uint256 expirationTime;
        bool deleted;
        uint256 createdAt;
        uint256 updatedAt;
        address creator;
    }
    
    struct FileMetadata {
        string fileName;
        string contentType;
        string description;
        bytes32 checksum;
        uint256 version;
        mapping(string => string) customAttributes;
    }
    
    struct AccessControl {
        address[] readers;
        address[] writers;
        address[] admins;
        bool publicRead;
        bool publicWrite;
    }
    
    // ============ FILE MANAGEMENT ============
    
    /**
     * @notice Create a new file on HFS
     * @param contents The file contents
     * @param memo Description of the file
     * @param keys Addresses that can manage the file
     * @param expirationTime When the file expires (0 for no expiration)
     * @return fileId The created file ID
     */
    function createFile(
        bytes memory contents,
        string memory memo,
        address[] memory keys,
        uint256 expirationTime
    ) external payable returns (bytes32 fileId);
    
    /**
     * @notice Create a file with metadata
     * @param contents The file contents
     * @param memo Description of the file
     * @param fileName Original file name
     * @param contentType MIME type
     * @param keys Management keys
     * @return fileId The created file ID
     */
    function createFileWithMetadata(
        bytes memory contents,
        string memory memo,
        string memory fileName,
        string memory contentType,
        address[] memory keys
    ) external payable returns (bytes32 fileId);
    
    /**
     * @notice Update file contents
     * @param fileId The file to update
     * @param newContents New file contents
     */
    function updateFile(bytes32 fileId, bytes memory newContents) external;
    
    /**
     * @notice Append data to existing file
     * @param fileId The file to append to
     * @param data Data to append
     */
    function appendToFile(bytes32 fileId, bytes memory data) external;
    
    /**
     * @notice Delete a file
     * @param fileId The file to delete
     */
    function deleteFile(bytes32 fileId) external;
    
    /**
     * @notice Get file information
     * @param fileId The file to query
     * @return info File information
     */
    function getFileInfo(bytes32 fileId) external view returns (FileInfo memory info);
    
    // ============ FILE ACCESS ============
    
    /**
     * @notice Get file contents
     * @param fileId The file to read
     * @return contents The file contents
     */
    function getFileContents(bytes32 fileId) external view returns (bytes memory contents);
    
    /**
     * @notice Get partial file contents
     * @param fileId The file to read
     * @param offset Starting position
     * @param length Number of bytes to read
     * @return contents Partial file contents
     */
    function getFileContentsPartial(
        bytes32 fileId,
        uint256 offset,
        uint256 length
    ) external view returns (bytes memory contents);
    
    /**
     * @notice Check if file exists
     * @param fileId The file to check
     * @return exists Whether the file exists
     */
    function fileExists(bytes32 fileId) external view returns (bool exists);
    
    /**
     * @notice Get file size
     * @param fileId The file to check
     * @return size File size in bytes
     */
    function getFileSize(bytes32 fileId) external view returns (uint256 size);
    
    /**
     * @notice Calculate file checksum
     * @param fileId The file to checksum
     * @return checksum SHA-256 checksum
     */
    function getFileChecksum(bytes32 fileId) external view returns (bytes32 checksum);
    
    // ============ ACCESS CONTROL ============
    
    /**
     * @notice Set file access permissions
     * @param fileId The file to modify
     * @param readers Addresses that can read
     * @param writers Addresses that can write
     * @param admins Addresses that can manage
     */
    function setFilePermissions(
        bytes32 fileId,
        address[] memory readers,
        address[] memory writers,
        address[] memory admins
    ) external;
    
    /**
     * @notice Grant read access to an address
     * @param fileId The file to modify
     * @param reader Address to grant access
     */
    function grantReadAccess(bytes32 fileId, address reader) external;
    
    /**
     * @notice Revoke read access from an address
     * @param fileId The file to modify
     * @param reader Address to revoke access
     */
    function revokeReadAccess(bytes32 fileId, address reader) external;
    
    /**
     * @notice Check if address can read file
     * @param fileId The file to check
     * @param reader Address to check
     * @return canRead Whether the address can read
     */
    function canReadFile(bytes32 fileId, address reader) external view returns (bool canRead);
    
    /**
     * @notice Check if address can write to file
     * @param fileId The file to check
     * @param writer Address to check
     * @return canWrite Whether the address can write
     */
    function canWriteFile(bytes32 fileId, address writer) external view returns (bool canWrite);
    
    // ============ FILE VERSIONING ============
    
    /**
     * @notice Create a new version of a file
     * @param fileId The original file
     * @param newContents New version contents
     * @param versionMemo Description of changes
     * @return newFileId The new version file ID
     */
    function createFileVersion(
        bytes32 fileId,
        bytes memory newContents,
        string memory versionMemo
    ) external payable returns (bytes32 newFileId);
    
    /**
     * @notice Get all versions of a file
     * @param fileId The original file
     * @return versions Array of version file IDs
     */
    function getFileVersions(bytes32 fileId) external view returns (bytes32[] memory versions);
    
    /**
     * @notice Get latest version of a file
     * @param fileId The original file
     * @return latestVersion The latest version file ID
     */
    function getLatestVersion(bytes32 fileId) external view returns (bytes32 latestVersion);
    
    // ============ BATCH OPERATIONS ============
    
    /**
     * @notice Create multiple files in one transaction
     * @param contents Array of file contents
     * @param memos Array of file descriptions
     * @param keys Array of management keys
     * @return fileIds Array of created file IDs
     */
    function createFiles(
        bytes[] memory contents,
        string[] memory memos,
        address[][] memory keys
    ) external payable returns (bytes32[] memory fileIds);
    
    /**
     * @notice Get multiple files' contents
     * @param fileIds Array of file IDs to read
     * @return contents Array of file contents
     */
    function getMultipleFiles(
        bytes32[] memory fileIds
    ) external view returns (bytes[] memory contents);
    
    // ============ UTILITY FUNCTIONS ============
    
    /**
     * @notice Generate file ID from content hash
     * @param contents File contents
     * @param salt Random salt for uniqueness
     * @return fileId Generated file ID
     */
    function generateFileId(
        bytes memory contents,
        bytes32 salt
    ) external pure returns (bytes32 fileId);
    
    /**
     * @notice Estimate storage cost for file
     * @param size File size in bytes
     * @param duration Storage duration in seconds
     * @return cost Estimated cost in tinybars
     */
    function estimateStorageCost(
        uint256 size,
        uint256 duration
    ) external view returns (uint256 cost);
    
    /**
     * @notice Get network file storage statistics
     * @return totalFiles Total number of files
     * @return totalSize Total storage used
     * @return averageSize Average file size
     */
    function getStorageStats() external view returns (
        uint256 totalFiles,
        uint256 totalSize,
        uint256 averageSize
    );
}
