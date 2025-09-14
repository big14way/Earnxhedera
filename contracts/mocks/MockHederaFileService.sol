// SPDX-License-Identifier: Apache-2.0
pragma solidity ^0.8.19;

import "../interfaces/IHederaFileService.sol";

/**
 * @title MockHederaFileService
 * @notice Mock implementation of Hedera File Service for testing
 */
contract MockHederaFileService is IHederaFileService {
    
    uint256 private fileCounter = 1;
    
    mapping(bytes32 => FileInfo) private files;
    mapping(bytes32 => bytes) private fileContents;
    mapping(bytes32 => AccessControl) private filePermissions;
    mapping(bytes32 => bytes32[]) private fileVersions;
    
    function createFile(
        bytes memory contents,
        string memory memo,
        address[] memory keys,
        uint256 expirationTime
    ) external payable override returns (bytes32 fileId) {
        fileId = keccak256(abi.encodePacked(block.timestamp, fileCounter, msg.sender, contents));
        fileCounter++;
        
        files[fileId] = FileInfo({
            fileId: fileId,
            memo: memo,
            size: contents.length,
            keys: keys,
            expirationTime: expirationTime == 0 ? type(uint256).max : expirationTime,
            deleted: false,
            createdAt: block.timestamp,
            updatedAt: block.timestamp,
            creator: msg.sender
        });
        
        fileContents[fileId] = contents;
        
        // Set default permissions
        filePermissions[fileId].admins = keys;
        filePermissions[fileId].writers = keys;
        filePermissions[fileId].readers = keys;
        filePermissions[fileId].publicRead = false;
        filePermissions[fileId].publicWrite = false;
        
        emit FileCreated(fileId, msg.sender, memo, contents.length, block.timestamp);
        return fileId;
    }
    
    function createFileWithMetadata(
        bytes memory contents,
        string memory memo,
        string memory fileName,
        string memory contentType,
        address[] memory keys
    ) external payable override returns (bytes32 fileId) {
        // Enhanced memo with metadata
        string memory enhancedMemo = string(abi.encodePacked(
            memo, " | File: ", fileName, " | Type: ", contentType
        ));
        
        return this.createFile{value: msg.value}(contents, enhancedMemo, keys, 0);
    }
    
    function updateFile(bytes32 fileId, bytes memory newContents) external override {
        require(files[fileId].fileId != bytes32(0), "File does not exist");
        require(!files[fileId].deleted, "File is deleted");
        require(_canWriteFile(fileId, msg.sender), "No write permission");
        
        fileContents[fileId] = newContents;
        files[fileId].size = newContents.length;
        files[fileId].updatedAt = block.timestamp;
        
        emit FileUpdated(fileId, msg.sender, newContents.length, block.timestamp);
    }
    
    function appendToFile(bytes32 fileId, bytes memory data) external override {
        require(files[fileId].fileId != bytes32(0), "File does not exist");
        require(!files[fileId].deleted, "File is deleted");
        require(_canWriteFile(fileId, msg.sender), "No write permission");
        
        bytes memory currentContents = fileContents[fileId];
        bytes memory newContents = abi.encodePacked(currentContents, data);
        
        fileContents[fileId] = newContents;
        files[fileId].size = newContents.length;
        files[fileId].updatedAt = block.timestamp;
        
        emit FileUpdated(fileId, msg.sender, newContents.length, block.timestamp);
    }
    
    function deleteFile(bytes32 fileId) external override {
        require(files[fileId].fileId != bytes32(0), "File does not exist");
        require(_isAdmin(fileId, msg.sender), "Not authorized");
        
        files[fileId].deleted = true;
        delete fileContents[fileId];
        
        emit FileDeleted(fileId, msg.sender, block.timestamp);
    }
    
    function getFileInfo(bytes32 fileId) external view override returns (FileInfo memory info) {
        return files[fileId];
    }
    
    function getFileContents(bytes32 fileId) external view override returns (bytes memory contents) {
        require(files[fileId].fileId != bytes32(0), "File does not exist");
        require(!files[fileId].deleted, "File is deleted");
        require(_canReadFile(fileId, msg.sender), "No read permission");
        
        return fileContents[fileId];
    }
    
    function getFileContentsPartial(
        bytes32 fileId,
        uint256 offset,
        uint256 length
    ) external view override returns (bytes memory contents) {
        bytes memory fullContents = this.getFileContents(fileId);
        require(offset < fullContents.length, "Offset out of bounds");
        
        uint256 endPos = offset + length;
        if (endPos > fullContents.length) {
            endPos = fullContents.length;
        }
        
        contents = new bytes(endPos - offset);
        for (uint256 i = 0; i < endPos - offset; i++) {
            contents[i] = fullContents[offset + i];
        }
        
        return contents;
    }
    
    function fileExists(bytes32 fileId) external view override returns (bool exists) {
        return files[fileId].fileId != bytes32(0) && !files[fileId].deleted;
    }
    
    function getFileSize(bytes32 fileId) external view override returns (uint256 size) {
        require(files[fileId].fileId != bytes32(0), "File does not exist");
        return files[fileId].size;
    }
    
    function getFileChecksum(bytes32 fileId) external view override returns (bytes32 checksum) {
        bytes memory contents = this.getFileContents(fileId);
        return keccak256(contents);
    }
    
    function setFilePermissions(
        bytes32 fileId,
        address[] memory readers,
        address[] memory writers,
        address[] memory admins
    ) external override {
        require(_isAdmin(fileId, msg.sender), "Not authorized");
        
        filePermissions[fileId].readers = readers;
        filePermissions[fileId].writers = writers;
        filePermissions[fileId].admins = admins;
    }
    
    function grantReadAccess(bytes32 fileId, address reader) external override {
        require(_isAdmin(fileId, msg.sender), "Not authorized");
        filePermissions[fileId].readers.push(reader);
    }
    
    function revokeReadAccess(bytes32 fileId, address reader) external override {
        require(_isAdmin(fileId, msg.sender), "Not authorized");
        
        address[] storage readers = filePermissions[fileId].readers;
        for (uint i = 0; i < readers.length; i++) {
            if (readers[i] == reader) {
                readers[i] = readers[readers.length - 1];
                readers.pop();
                break;
            }
        }
    }
    
    function canReadFile(bytes32 fileId, address reader) external view override returns (bool canRead) {
        return _canReadFile(fileId, reader);
    }
    
    function canWriteFile(bytes32 fileId, address writer) external view override returns (bool canWrite) {
        return _canWriteFile(fileId, writer);
    }
    
    function createFileVersion(
        bytes32 fileId,
        bytes memory newContents,
        string memory versionMemo
    ) external payable override returns (bytes32 newFileId) {
        require(files[fileId].fileId != bytes32(0), "Original file does not exist");
        require(_canWriteFile(fileId, msg.sender), "No write permission");
        
        // Create new file as version
        address[] memory keys = files[fileId].keys;
        newFileId = this.createFile{value: msg.value}(newContents, versionMemo, keys, 0);
        
        // Link to original file
        fileVersions[fileId].push(newFileId);
        
        return newFileId;
    }
    
    function getFileVersions(bytes32 fileId) external view override returns (bytes32[] memory versions) {
        return fileVersions[fileId];
    }
    
    function getLatestVersion(bytes32 fileId) external view override returns (bytes32 latestVersion) {
        bytes32[] memory versions = fileVersions[fileId];
        if (versions.length == 0) {
            return fileId; // Original file is the latest
        }
        return versions[versions.length - 1];
    }
    
    function createFiles(
        bytes[] memory contents,
        string[] memory memos,
        address[][] memory keys
    ) external payable override returns (bytes32[] memory fileIds) {
        require(contents.length == memos.length && memos.length == keys.length, "Array length mismatch");
        
        fileIds = new bytes32[](contents.length);
        uint256 valuePerFile = msg.value / contents.length;
        
        for (uint i = 0; i < contents.length; i++) {
            fileIds[i] = this.createFile{value: valuePerFile}(contents[i], memos[i], keys[i], 0);
        }
        
        return fileIds;
    }
    
    function getMultipleFiles(
        bytes32[] memory fileIds
    ) external view override returns (bytes[] memory contents) {
        contents = new bytes[](fileIds.length);
        
        for (uint i = 0; i < fileIds.length; i++) {
            contents[i] = this.getFileContents(fileIds[i]);
        }
        
        return contents;
    }
    
    function generateFileId(
        bytes memory contents,
        bytes32 salt
    ) external pure override returns (bytes32 fileId) {
        return keccak256(abi.encodePacked(contents, salt));
    }
    
    function estimateStorageCost(
        uint256 size,
        uint256 duration
    ) external pure override returns (uint256 cost) {
        // Mock calculation: 1 tinybar per KB per day
        uint256 sizeInKB = (size + 1023) / 1024; // Round up to KB
        uint256 durationInDays = (duration + 86399) / 86400; // Round up to days
        return sizeInKB * durationInDays;
    }
    
    function getStorageStats() external view override returns (
        uint256 totalFiles,
        uint256 totalSize,
        uint256 averageSize
    ) {
        totalFiles = fileCounter - 1;
        totalSize = 0;
        
        // This is inefficient but works for testing
        for (uint256 i = 1; i < fileCounter; i++) {
            bytes32 fileId = keccak256(abi.encodePacked(i));
            if (files[fileId].fileId != bytes32(0) && !files[fileId].deleted) {
                totalSize += files[fileId].size;
            }
        }
        
        averageSize = totalFiles > 0 ? totalSize / totalFiles : 0;
        
        return (totalFiles, totalSize, averageSize);
    }
    
    // Internal helper functions
    function _canReadFile(bytes32 fileId, address reader) internal view returns (bool) {
        if (filePermissions[fileId].publicRead) return true;
        
        address[] memory readers = filePermissions[fileId].readers;
        for (uint i = 0; i < readers.length; i++) {
            if (readers[i] == reader) return true;
        }
        
        return _isAdmin(fileId, reader);
    }
    
    function _canWriteFile(bytes32 fileId, address writer) internal view returns (bool) {
        if (filePermissions[fileId].publicWrite) return true;
        
        address[] memory writers = filePermissions[fileId].writers;
        for (uint i = 0; i < writers.length; i++) {
            if (writers[i] == writer) return true;
        }
        
        return _isAdmin(fileId, writer);
    }
    
    function _isAdmin(bytes32 fileId, address user) internal view returns (bool) {
        address[] memory admins = filePermissions[fileId].admins;
        for (uint i = 0; i < admins.length; i++) {
            if (admins[i] == user) return true;
        }
        
        // File creator is always admin
        return files[fileId].creator == user;
    }
}
