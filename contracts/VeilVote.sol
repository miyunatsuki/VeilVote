// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint8, euint32, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// @title VeilVote
/// @notice A simple onchain voting system with encrypted ballots and encrypted tallies (FHEVM).
/// @dev Vote choices remain encrypted onchain, and tallies are only publicly decryptable after the poll is ended.
contract VeilVote is ZamaEthereumConfig {
    struct PollMeta {
        address creator;
        string name;
        uint64 startTime;
        uint64 endTime;
        uint8 optionCount;
        bool ended;
    }

    error PollNotFound(uint256 pollId);
    error InvalidOptionCount(uint256 optionCount);
    error InvalidTimeRange(uint64 startTime, uint64 endTime);
    error PollNotStarted(uint256 pollId);
    error PollAlreadyEnded(uint256 pollId);
    error VotingClosed(uint256 pollId);
    error AlreadyVoted(uint256 pollId, address voter);

    event PollCreated(
        uint256 indexed pollId,
        address indexed creator,
        string name,
        uint8 optionCount,
        uint64 startTime,
        uint64 endTime
    );
    event VoteCast(uint256 indexed pollId, address indexed voter);
    event PollEnded(uint256 indexed pollId, address indexed endedBy);

    uint256 public pollCount;

    mapping(uint256 pollId => PollMeta) private _polls;
    mapping(uint256 pollId => string[4]) private _options;
    mapping(uint256 pollId => euint32[4]) private _tallies;
    mapping(uint256 pollId => mapping(address voter => bool)) private _hasVoted;
    mapping(uint256 pollId => mapping(address voter => euint8)) private _votes;

    function createPoll(
        string calldata name,
        string[] calldata options,
        uint64 startTime,
        uint64 endTime
    ) external returns (uint256 pollId) {
        uint256 optionCount = options.length;
        if (optionCount < 2 || optionCount > 4) revert InvalidOptionCount(optionCount);
        if (startTime >= endTime || endTime <= uint64(block.timestamp)) revert InvalidTimeRange(startTime, endTime);

        pollId = ++pollCount;

        PollMeta storage meta = _polls[pollId];
        meta.creator = msg.sender;
        meta.name = name;
        meta.startTime = startTime;
        meta.endTime = endTime;
        meta.optionCount = uint8(optionCount);
        meta.ended = false;

        for (uint256 i = 0; i < optionCount; i++) {
            _options[pollId][i] = options[i];
        }

        for (uint256 i = 0; i < 4; i++) {
            _tallies[pollId][i] = FHE.asEuint32(0);
            FHE.allowThis(_tallies[pollId][i]);
        }

        emit PollCreated(pollId, msg.sender, name, uint8(optionCount), startTime, endTime);
    }

    function vote(uint256 pollId, externalEuint8 encryptedChoice, bytes calldata inputProof) external {
        PollMeta storage meta = _polls[pollId];
        if (meta.creator == address(0)) revert PollNotFound(pollId);
        if (meta.ended) revert PollAlreadyEnded(pollId);

        uint64 nowTs = uint64(block.timestamp);
        if (nowTs < meta.startTime) revert PollNotStarted(pollId);
        if (nowTs >= meta.endTime) revert VotingClosed(pollId);

        if (_hasVoted[pollId][msg.sender]) revert AlreadyVoted(pollId, msg.sender);
        _hasVoted[pollId][msg.sender] = true;

        euint8 choice = FHE.fromExternal(encryptedChoice, inputProof);
        _votes[pollId][msg.sender] = choice;
        FHE.allowThis(choice);
        FHE.allow(choice, msg.sender);

        euint32 one = FHE.asEuint32(1);
        euint32 zero = FHE.asEuint32(0);

        for (uint8 i = 0; i < 4; i++) {
            ebool isSelected = FHE.eq(choice, i);
            euint32 increment = FHE.select(isSelected, one, zero);
            _tallies[pollId][i] = FHE.add(_tallies[pollId][i], increment);
            FHE.allowThis(_tallies[pollId][i]);
        }

        emit VoteCast(pollId, msg.sender);
    }

    function endPoll(uint256 pollId) external {
        PollMeta storage meta = _polls[pollId];
        if (meta.creator == address(0)) revert PollNotFound(pollId);
        if (meta.ended) revert PollAlreadyEnded(pollId);
        if (uint64(block.timestamp) < meta.endTime) revert VotingClosed(pollId);

        meta.ended = true;

        for (uint256 i = 0; i < 4; i++) {
            FHE.makePubliclyDecryptable(_tallies[pollId][i]);
        }

        emit PollEnded(pollId, msg.sender);
    }

    function getPoll(uint256 pollId) external view returns (PollMeta memory meta, string[4] memory options) {
        meta = _polls[pollId];
        if (meta.creator == address(0)) revert PollNotFound(pollId);
        options = _options[pollId];
    }

    function hasVoted(uint256 pollId, address voter) external view returns (bool) {
        PollMeta storage meta = _polls[pollId];
        if (meta.creator == address(0)) revert PollNotFound(pollId);
        return _hasVoted[pollId][voter];
    }

    function getEncryptedVote(uint256 pollId, address voter) external view returns (euint8) {
        PollMeta storage meta = _polls[pollId];
        if (meta.creator == address(0)) revert PollNotFound(pollId);
        return _votes[pollId][voter];
    }

    function getEncryptedTallies(uint256 pollId) external view returns (euint32[4] memory) {
        PollMeta storage meta = _polls[pollId];
        if (meta.creator == address(0)) revert PollNotFound(pollId);
        return _tallies[pollId];
    }
}
