// SPDX-License-Identifier: UNLICENSED
pragma solidity ^0.8.24;

/**
 * @title SimpleAuction
 * @dev A simple auction contract where users can place bids. The highest bidder wins.
 */
contract Auction {
    address payable public beneficiary;
    uint public auctionEndTime;

    // Current state of the auction.
    address public highestBidder;
    uint public highestBid;

    // Allowed withdrawals of previous bids.
    mapping(address => uint) pendingReturns;

    // Set to true at the end, disallows any change.
    bool ended;

    // Events that will be emitted on changes.
    event HighestBidIncreased(address bidder, uint amount);
    event AuctionEnded(address winner, uint amount);

    /**
     * @dev Create a simple auction with `_biddingTime` seconds bidding time on behalf of the beneficiary address.
     * @param _biddingTime duration of the auction in seconds
     * @param _beneficiary address that will receive the final amount
     */
    constructor(
        uint _biddingTime,
        address payable _beneficiary
    ) {
        beneficiary = _beneficiary;
        auctionEndTime = block.timestamp + _biddingTime;
    }

    /**
     * @dev Bid on the auction with the value sent together with this transaction.
     * The value will only be refunded if the auction is not won.
     */
    function bid() public payable {
        // Revert the call if the bidding period is over.
        require(
            block.timestamp <= auctionEndTime,
            "Auction already ended."
        );

        // If the bid is not higher, send the money back.
        require(
            msg.value > highestBid,
            "There already is a higher bid."
        );

        if (highestBid != 0) {
            // Sending back the money by simply using highestBidder.send(highestBid) is a security risk
            // because it could execute an untrusted contract.
            // It is always safer to let them withdraw their money themselves.
            pendingReturns[highestBidder] += highestBid;
        }
        highestBidder = msg.sender;
        highestBid = msg.value;
        emit HighestBidIncreased(msg.sender, msg.value);
    }

    /**
     * @dev Withdraw a bid that was overbid.
     */
    function withdraw() public returns (bool) {
        uint amount = pendingReturns[msg.sender];
        if (amount > 0) {
            // It is important to set this to zero because the recipient
            // can call this function again as part of the receiving call
            // before `send` returns.
            pendingReturns[msg.sender] = 0;

            if (!payable(msg.sender).send(amount)) {
                // No need to call throw here, just reset the amount owing
                pendingReturns[msg.sender] = amount;
                return false;
            }
        }
        return true;
    }

    /**
     * @dev End the auction and send the highest bid to the beneficiary.
     */
    function auctionEnd() public {
        // 1. Conditions
        require(block.timestamp >= auctionEndTime, "Auction not yet ended.");
        require(!ended, "auctionEnd has already been called.");

        // 2. Effects
        ended = true;
        emit AuctionEnded(highestBidder, highestBid);

        // 3. Interaction
        beneficiary.transfer(highestBid);
    }

    function getPendingReturn(address _address) public view returns (uint) {
        return pendingReturns[_address];
    }
}
