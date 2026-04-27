import { buildModule } from "@nomicfoundation/hardhat-ignition/modules";

const biddingTime = 3600; // 1 hour

export default buildModule("AuctionModule", (m) => {
  const beneficiary = m.getAccount(0);
  const duration = m.getParameter("duration", biddingTime);

  const auction = m.contract("Auction", [duration, beneficiary]);

  return { auction };
});
