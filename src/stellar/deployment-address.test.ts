import { hash, Address, Keypair, Networks, xdr } from "@stellar/stellar-sdk";
import { expect, it } from "vitest";
import { deriveContractAddress } from "../../node_modules/smart-account-kit/dist/utils.js";
import { deploymentContractId } from "./relayer";

it("derives the same address the wallet kit does for the same passkey", () => {
  const credential = Buffer.from("a-passkey-credential-id");
  const deployer = Keypair.fromRawEd25519Seed(hash(Buffer.from("deployer")));
  const preimage = xdr.ContractIdPreimage.contractIdPreimageFromAddress(new xdr.ContractIdPreimageFromAddress({
    address: new Address(deployer.publicKey()).toScAddress(), salt: hash(credential),
  }));
  expect(deploymentContractId(preimage)).toBe(deriveContractAddress(credential, deployer.publicKey(), Networks.TESTNET));
});
