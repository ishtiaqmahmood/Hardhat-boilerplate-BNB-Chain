import { expect } from "chai";
import pkg from "hardhat";
const { ethers } = pkg;
import {
  time,
  loadFixture,
} from "@nomicfoundation/hardhat-toolbox/network-helpers.js";

describe("Auction", function () {
  async function deployAuctionFixture() {
    const biddingTime = 3600; // 1 hour
    const [owner, bidder1, bidder2] = await ethers.getSigners();

    const Auction = await ethers.getContractFactory("Auction");
    const auction = await Auction.deploy(biddingTime, owner.address);

    return { auction, biddingTime, owner, bidder1, bidder2 };
  }

  describe("Deployment", function () {
    it("Should set the right beneficiary", async function () {
      const { auction, owner } = await loadFixture(deployAuctionFixture);
      expect(await auction.beneficiary()).to.equal(owner.address);
    });

    it("Should set the right end time", async function () {
      const { auction, biddingTime } = await loadFixture(deployAuctionFixture);
      const latestTime = await time.latest();
      // Use a small range to account for the time elapsed during deployment
      expect(await auction.auctionEndTime()).to.be.closeTo(
        latestTime + biddingTime,
        10
      );
    });
  });

  describe("Bidding", function () {
    it("Should allow bidding", async function () {
      const { auction, bidder1 } = await loadFixture(deployAuctionFixture);
      const bidAmount = ethers.parseEther("1.0");

      await expect(auction.connect(bidder1).bid({ value: bidAmount }))
        .to.emit(auction, "HighestBidIncreased")
        .withArgs(bidder1.address, bidAmount);

      expect(await auction.highestBidder()).to.equal(bidder1.address);
      expect(await auction.highestBid()).to.equal(bidAmount);
    });

    it("Should fail if bid is not higher than current highest", async function () {
      const { auction, bidder1, bidder2 } = await loadFixture(
        deployAuctionFixture
      );
      const firstBid = ethers.parseEther("1.0");
      await auction.connect(bidder1).bid({ value: firstBid });

      const secondBid = ethers.parseEther("0.5");
      await expect(
        auction.connect(bidder2).bid({ value: secondBid })
      ).to.be.revertedWith("There already is a higher bid.");
    });

    it("Should fail if auction already ended", async function () {
      const { auction, biddingTime } = await loadFixture(deployAuctionFixture);
      await time.increase(biddingTime + 1);

      await expect(
        auction.bid({ value: ethers.parseEther("1.0") })
      ).to.be.revertedWith("Auction already ended.");
    });

    it("Should record pending returns for outbid bidders", async function () {
      const { auction, bidder1, bidder2 } = await loadFixture(
        deployAuctionFixture
      );
      const firstBid = ethers.parseEther("1.0");
      await auction.connect(bidder1).bid({ value: firstBid });

      const secondBid = ethers.parseEther("2.0");
      await auction.connect(bidder2).bid({ value: secondBid });

      expect(await auction.getPendingReturn(bidder1.address)).to.equal(firstBid);
    });
  });

  describe("Withdrawals", function () {
    it("Should allow bidders to withdraw their funds", async function () {
      const { auction, bidder1, bidder2 } = await loadFixture(
        deployAuctionFixture
      );
      const firstBid = ethers.parseEther("1.0");
      await auction.connect(bidder1).bid({ value: firstBid });

      const secondBid = ethers.parseEther("2.0");
      await auction.connect(bidder2).bid({ value: secondBid });

      const initialBalance = await ethers.provider.getBalance(bidder1.address);
      const tx = await auction.connect(bidder1).withdraw();
      const receipt = await tx.wait();
      const gasSpent = receipt.gasUsed * receipt.gasPrice;

      const finalBalance = await ethers.provider.getBalance(bidder1.address);
      expect(finalBalance).to.equal(initialBalance + firstBid - gasSpent);
      expect(await auction.getPendingReturn(bidder1.address)).to.equal(0);
    });
  });

  describe("Auction End", function () {
    it("Should fail if ended too early", async function () {
      const { auction } = await loadFixture(deployAuctionFixture);
      await expect(auction.auctionEnd()).to.be.revertedWith(
        "Auction not yet ended."
      );
    });

    it("Should transfer the highest bid to beneficiary", async function () {
      const { auction, owner, bidder1, biddingTime } = await loadFixture(
        deployAuctionFixture
      );
      const bidAmount = ethers.parseEther("1.0");
      await auction.connect(bidder1).bid({ value: bidAmount });

      await time.increase(biddingTime + 1);

      const initialBeneficiaryBalance = await ethers.provider.getBalance(
        owner.address
      );

      // If owner is the one calling auctionEnd, they pay gas
      const tx = await auction.auctionEnd();
      const receipt = await tx.wait();
      const gasSpent = receipt.gasUsed * receipt.gasPrice;

      const finalBeneficiaryBalance = await ethers.provider.getBalance(
        owner.address
      );

      expect(finalBeneficiaryBalance).to.equal(
        initialBeneficiaryBalance + bidAmount - gasSpent
      );
    });

    it("Should fail if auctionEnd is called twice", async function () {
      const { auction, biddingTime } = await loadFixture(deployAuctionFixture);
      await time.increase(biddingTime + 1);
      await auction.auctionEnd();
      await expect(auction.auctionEnd()).to.be.revertedWith(
        "auctionEnd has already been called."
      );
    });
  });
});
