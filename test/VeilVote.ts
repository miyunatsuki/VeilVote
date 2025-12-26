import { HardhatEthersSigner } from "@nomicfoundation/hardhat-ethers/signers";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { expect } from "chai";
import { FhevmType } from "@fhevm/hardhat-plugin";
import { ethers, fhevm } from "hardhat";
import { VeilVote, VeilVote__factory } from "../types";

type Signers = {
  deployer: HardhatEthersSigner;
  alice: HardhatEthersSigner;
  bob: HardhatEthersSigner;
};

async function deployFixture() {
  const factory = (await ethers.getContractFactory("VeilVote")) as VeilVote__factory;
  const contract = (await factory.deploy()) as VeilVote;
  const contractAddress = await contract.getAddress();
  return { contract, contractAddress };
}

describe("VeilVote", function () {
  let signers: Signers;
  let contract: VeilVote;
  let contractAddress: string;

  before(async function () {
    const ethSigners = await ethers.getSigners();
    signers = { deployer: ethSigners[0], alice: ethSigners[1], bob: ethSigners[2] };
  });

  beforeEach(async function () {
    if (!fhevm.isMock) {
      console.warn(`This hardhat test suite cannot run on Sepolia Testnet`);
      this.skip();
    }
    ({ contract, contractAddress } = await deployFixture());
  });

  it("creates a poll and accepts an encrypted vote", async function () {
    const now = await time.latest();
    const startTime = now - 1;
    const endTime = now + 30;
    const options = ["A", "B"];

    const txCreate = await contract.connect(signers.deployer).createPoll("Test", options, startTime, endTime);
    await txCreate.wait();

    const pollId = await contract.pollCount();
    expect(pollId).to.eq(1n);

    const { meta, options: storedOptions } = await contract.getPoll(pollId);
    expect(meta.creator).to.eq(signers.deployer.address);
    expect(meta.optionCount).to.eq(2);
    expect(meta.ended).to.eq(false);
    expect(storedOptions[0]).to.eq("A");
    expect(storedOptions[1]).to.eq("B");

    const encryptedInput = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add8(1).encrypt();
    const txVote = await contract.connect(signers.alice).vote(pollId, encryptedInput.handles[0], encryptedInput.inputProof);
    await txVote.wait();

    expect(await contract.hasVoted(pollId, signers.alice.address)).to.eq(true);
    expect(await contract.hasVoted(pollId, signers.bob.address)).to.eq(false);

    await time.increaseTo(endTime);
    await (await contract.connect(signers.bob).endPoll(pollId)).wait();

    const tallies = await contract.getEncryptedTallies(pollId);
    const clearA = await fhevm.publicDecryptEuint(FhevmType.euint32, tallies[0]);
    const clearB = await fhevm.publicDecryptEuint(FhevmType.euint32, tallies[1]);
    expect(clearA).to.eq(0n);
    expect(clearB).to.eq(1n);

    const encryptedVote = await contract.getEncryptedVote(pollId, signers.alice.address);
    const clearVote = await fhevm.userDecryptEuint(FhevmType.euint8, encryptedVote, contractAddress, signers.alice);
    expect(clearVote).to.eq(1n);
  });

  it("prevents double voting and allows ending after end time", async function () {
    const now = await time.latest();
    const startTime = now - 1;
    const endTime = now + 10;
    const options = ["A", "B", "C"];

    await (await contract.connect(signers.deployer).createPoll("Test", options, startTime, endTime)).wait();
    const pollId = await contract.pollCount();

    const encryptedInput = await fhevm.createEncryptedInput(contractAddress, signers.alice.address).add8(2).encrypt();
    await (await contract.connect(signers.alice).vote(pollId, encryptedInput.handles[0], encryptedInput.inputProof)).wait();

    await expect(contract.connect(signers.alice).vote(pollId, encryptedInput.handles[0], encryptedInput.inputProof)).to.be.reverted;

    await time.increaseTo(endTime);
    await (await contract.connect(signers.bob).endPoll(pollId)).wait();

    const { meta } = await contract.getPoll(pollId);
    expect(meta.ended).to.eq(true);

    await expect(contract.connect(signers.bob).vote(pollId, encryptedInput.handles[0], encryptedInput.inputProof)).to.be.reverted;
  });
});
