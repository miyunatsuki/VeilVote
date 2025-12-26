import { DeployFunction } from "hardhat-deploy/types";
import { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployer } = await hre.getNamedAccounts();
  const { deploy } = hre.deployments;

  const deployedVeilVote = await deploy("VeilVote", {
    from: deployer,
    log: true,
  });

  console.log(`VeilVote contract: `, deployedVeilVote.address);
};
export default func;
func.id = "deploy_veilVote"; // id required to prevent reexecution
func.tags = ["VeilVote"];
