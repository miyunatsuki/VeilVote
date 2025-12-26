import { FhevmType } from "@fhevm/hardhat-plugin";
import { task } from "hardhat/config";
import type { TaskArguments } from "hardhat/types";

task("task:veilvote:address", "Prints the VeilVote contract address").setAction(async function (
  _taskArguments: TaskArguments,
  hre,
) {
  const { deployments } = hre;
  const deployment = await deployments.get("VeilVote");
  console.log("VeilVote address is " + deployment.address);
});

task("task:veilvote:create-poll", "Creates a poll")
  .addParam("name", "Poll name")
  .addParam("options", "Comma-separated option labels (2-4)")
  .addOptionalParam("start", "Start time (unix seconds). Defaults to now", undefined)
  .addOptionalParam("end", "End time (unix seconds). Defaults to now+3600", undefined)
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments } = hre;

    const deployment = await deployments.get("VeilVote");
    const contract = await ethers.getContractAt("VeilVote", deployment.address);
    const [signer] = await ethers.getSigners();

    const options = String(taskArguments.options)
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const now = Math.floor(Date.now() / 1000);
    const startTime = taskArguments.start ? Number(taskArguments.start) : now;
    const endTime = taskArguments.end ? Number(taskArguments.end) : now + 3600;

    const tx = await contract.connect(signer).createPoll(String(taskArguments.name), options, startTime, endTime);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("task:veilvote:vote", "Casts an encrypted vote for a poll")
  .addParam("poll", "Poll id")
  .addParam("choice", "Choice index (0-3)")
  .addOptionalParam("address", "Optionally specify the VeilVote contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const deployment = taskArguments.address ? { address: String(taskArguments.address) } : await deployments.get("VeilVote");
    const contract = await ethers.getContractAt("VeilVote", deployment.address);
    const [signer] = await ethers.getSigners();

    const pollId = BigInt(taskArguments.poll);
    const choice = Number(taskArguments.choice);
    if (!Number.isInteger(choice) || choice < 0 || choice > 3) {
      throw new Error(`Argument --choice must be an integer between 0 and 3`);
    }

    const encryptedInput = await fhevm
      .createEncryptedInput(deployment.address, signer.address)
      .add8(choice)
      .encrypt();

    const tx = await contract.connect(signer).vote(pollId, encryptedInput.handles[0], encryptedInput.inputProof);
    console.log(`Wait for tx:${tx.hash}...`);
    const receipt = await tx.wait();
    console.log(`tx:${tx.hash} status=${receipt?.status}`);
  });

task("task:veilvote:user-decrypt-tallies", "User-decrypts encrypted tallies (mock only)")
  .addParam("poll", "Poll id")
  .addOptionalParam("address", "Optionally specify the VeilVote contract address")
  .setAction(async function (taskArguments: TaskArguments, hre) {
    const { ethers, deployments, fhevm } = hre;

    await fhevm.initializeCLIApi();

    const deployment = taskArguments.address ? { address: String(taskArguments.address) } : await deployments.get("VeilVote");
    const contract = await ethers.getContractAt("VeilVote", deployment.address);
    const [signer] = await ethers.getSigners();

    const pollId = BigInt(taskArguments.poll);
    const tallies = await contract.getEncryptedTallies(pollId);

    const clear: number[] = [];
    for (let i = 0; i < 4; i++) {
      const v = tallies[i];
      if (v === ethers.ZeroHash) {
        clear.push(0);
        continue;
      }
      const n = await fhevm.userDecryptEuint(FhevmType.euint32, v, deployment.address, signer);
      clear.push(Number(n));
    }
    console.log(`Tallies: [${clear.join(", ")}]`);
  });

