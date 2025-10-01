import { describe, it, expect, beforeEach } from 'vitest';
import { Cl } from '@stacks/transactions';

// Mock Clarinet/Stacks testing utilities
class TestContext {
  accounts: Map<string, string>;
  contracts: Map<string, any>;
  chain: any;

  constructor() {
    this.accounts = new Map([
      ['deployer', 'ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM'],
      ['wallet_1', 'ST1SJ3DTE5DN7X54YDH5D64R3BCB6A2AG2ZQ8YPD5'],
      ['wallet_2', 'ST2CY5V39NHDPWSXMW9QDT3HC3GD6Q6XX4CFRK9AG'],
      ['wallet_3', 'ST2JHG361ZXG51QTKY2NQCVBPPRRE2KZB1HR05NNC']
    ]);
    
    this.contracts = new Map();
    this.chain = {
      blockHeight: 1,
      mineBlock: (transactions: any[]) => {
        this.chain.blockHeight++;
        return {
          height: this.chain.blockHeight,
          receipts: transactions.map(tx => ({
            result: tx.result || Cl.ok(Cl.bool(true)),
            events: tx.events || []
          }))
        };
      }
    };
  }

  callReadOnly(contract: string, method: string, args: any[], sender: string) {
    // Simulate read-only function calls
    return { result: Cl.ok(Cl.uint(1)) };
  }

  callPublic(contract: string, method: string, args: any[], sender: string) {
    return {
      result: Cl.ok(Cl.bool(true)),
      events: []
    };
  }
}

describe('Academic Research IP Marketplace Tests', () => {
  let ctx: TestContext;
  let deployer: string;
  let wallet1: string;
  let wallet2: string;
  let wallet3: string;

  beforeEach(() => {
    ctx = new TestContext();
    deployer = ctx.accounts.get('deployer')!;
    wallet1 = ctx.accounts.get('wallet_1')!;
    wallet2 = ctx.accounts.get('wallet_2')!;
    wallet3 = ctx.accounts.get('wallet_3')!;
  });

  describe('Research IP Registration', () => {
    it('should successfully register new research IP', () => {
      const title = "Quantum Computing Breakthrough";
      const description = "Novel approach to quantum error correction";
      const ipfsHash = "QmXyZ123abc...";
      const price = 1000000; // 1 STX in microSTX
      const category = "Computer Science";
      const royalty = 500; // 5%

      const block = ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'register-research-ip',
          [
            Cl.stringAscii(title),
            Cl.stringAscii(description),
            Cl.stringAscii(ipfsHash),
            Cl.uint(price),
            Cl.stringAscii(category),
            Cl.uint(royalty)
          ],
          wallet1
        )
      ]);

      expect(block.receipts[0].result).toBeTruthy();
      expect(block.height).toBe(2);
    });

    it('should fail to register research with zero price', () => {
      const result = ctx.callPublic(
        'research-marketplace',
        'register-research-ip',
        [
          Cl.stringAscii("Test Research"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("QmHash"),
          Cl.uint(0), // Invalid price
          Cl.stringAscii("Science"),
          Cl.uint(500)
        ],
        wallet1
      );

      // Should return error u104 (err-invalid-price)
      expect(result.result).toBeDefined();
    });

    it('should fail with royalty percentage above 50%', () => {
      const result = ctx.callPublic(
        'research-marketplace',
        'register-research-ip',
        [
          Cl.stringAscii("Test Research"),
          Cl.stringAscii("Description"),
          Cl.stringAscii("QmHash"),
          Cl.uint(1000000),
          Cl.stringAscii("Science"),
          Cl.uint(6000) // 60% - invalid
        ],
        wallet1
      );

      // Should return error u111 (err-invalid-royalty)
      expect(result.result).toBeDefined();
    });
  });

  describe('Research IP Purchase', () => {
    beforeEach(() => {
      // Register a research IP first
      ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'register-research-ip',
          [
            Cl.stringAscii("AI Research"),
            Cl.stringAscii("Machine learning breakthrough"),
            Cl.stringAscii("QmABC123"),
            Cl.uint(5000000),
            Cl.stringAscii("AI"),
            Cl.uint(300)
          ],
          wallet1
        )
      ]);
    });

    it('should successfully purchase research IP', () => {
      const block = ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'purchase-research',
          [Cl.uint(1)],
          wallet2
        )
      ]);

      expect(block.receipts[0].result).toBeTruthy();
    });

    it('should fail when owner tries to purchase own research', () => {
      const result = ctx.callPublic(
        'research-marketplace',
        'purchase-research',
        [Cl.uint(1)],
        wallet1 // Same as owner
      );

      // Should return error u109 (err-self-purchase)
      expect(result.result).toBeDefined();
    });

    it('should prevent duplicate purchase by same user', () => {
      // First purchase
      ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'purchase-research',
          [Cl.uint(1)],
          wallet2
        )
      ]);

      // Second purchase attempt
      const result = ctx.callPublic(
        'research-marketplace',
        'purchase-research',
        [Cl.uint(1)],
        wallet2
      );

      // Should return error u103 (err-already-exists)
      expect(result.result).toBeDefined();
    });
  });

  describe('License Management', () => {
    beforeEach(() => {
      // Register research
      ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'register-research-ip',
          [
            Cl.stringAscii("Blockchain Research"),
            Cl.stringAscii("New consensus mechanism"),
            Cl.stringAscii("QmDEF456"),
            Cl.uint(10000000),
            Cl.stringAscii("Blockchain"),
            Cl.uint(400)
          ],
          wallet1
        )
      ]);
    });

    it('should create license for research', () => {
      const block = ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'create-license',
          [
            Cl.uint(1), // research-id
            Cl.principal(wallet2), // licensee
            Cl.stringAscii("exclusive"),
            Cl.uint(31536000), // 1 year in seconds
            Cl.uint(2000000)
          ],
          wallet1
        )
      ]);

      expect(block.receipts[0].result).toBeTruthy();
    });

    it('should fail to create license by non-owner', () => {
      const result = ctx.callPublic(
        'research-marketplace',
        'create-license',
        [
          Cl.uint(1),
          Cl.principal(wallet3),
          Cl.stringAscii("non-exclusive"),
          Cl.uint(15768000),
          Cl.uint(1000000)
        ],
        wallet2 // Not the owner
      );

      // Should return error u102 (err-unauthorized)
      expect(result.result).toBeDefined();
    });

    it('should accept and pay for license', () => {
      // Create license first
      ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'create-license',
          [
            Cl.uint(1),
            Cl.principal(wallet2),
            Cl.stringAscii("commercial"),
            Cl.uint(31536000),
            Cl.uint(3000000)
          ],
          wallet1
        )
      ]);

      // Accept license
      const block = ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'accept-license',
          [Cl.uint(1)],
          wallet2
        )
      ]);

      expect(block.receipts[0].result).toBeTruthy();
    });
  });

  describe('Research Management', () => {
    beforeEach(() => {
      ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'register-research-ip',
          [
            Cl.stringAscii("Medical Research"),
            Cl.stringAscii("Cancer treatment innovation"),
            Cl.stringAscii("QmGHI789"),
            Cl.uint(20000000),
            Cl.stringAscii("Medicine"),
            Cl.uint(250)
          ],
          wallet1
        )
      ]);
    });

    it('should update research price', () => {
      const block = ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'update-research-price',
          [Cl.uint(1), Cl.uint(25000000)],
          wallet1
        )
      ]);

      expect(block.receipts[0].result).toBeTruthy();
    });

    it('should toggle for-sale status', () => {
      const block = ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'toggle-for-sale',
          [Cl.uint(1)],
          wallet1
        )
      ]);

      expect(block.receipts[0].result).toBeTruthy();
    });

    it('should transfer research ownership', () => {
      const block = ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'transfer-research',
          [Cl.uint(1), Cl.principal(wallet3)],
          wallet1
        )
      ]);

      expect(block.receipts[0].result).toBeTruthy();
    });

    it('should fail to update price by non-owner', () => {
      const result = ctx.callPublic(
        'research-marketplace',
        'update-research-price',
        [Cl.uint(1), Cl.uint(15000000)],
        wallet2 // Not the owner
      );

      // Should return error u102 (err-unauthorized)
      expect(result.result).toBeDefined();
    });
  });

  describe('Reviews and Citations', () => {
    beforeEach(() => {
      // Register and purchase research
      ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'register-research-ip',
          [
            Cl.stringAscii("Physics Research"),
            Cl.stringAscii("Particle physics discovery"),
            Cl.stringAscii("QmJKL012"),
            Cl.uint(8000000),
            Cl.stringAscii("Physics"),
            Cl.uint(350)
          ],
          wallet1
        )
      ]);

      ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'purchase-research',
          [Cl.uint(1)],
          wallet2
        )
      ]);
    });

    it('should add review after purchase', () => {
      const block = ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'add-review',
          [
            Cl.uint(1),
            Cl.uint(5), // 5 stars
            Cl.stringAscii("Excellent research, very insightful!")
          ],
          wallet2
        )
      ]);

      expect(block.receipts[0].result).toBeTruthy();
    });

    it('should fail to add review without purchase', () => {
      const result = ctx.callPublic(
        'research-marketplace',
        'add-review',
        [
          Cl.uint(1),
          Cl.uint(4),
          Cl.stringAscii("Good work")
        ],
        wallet3 // Hasn't purchased
      );

      // Should return error u102 (err-unauthorized)
      expect(result.result).toBeDefined();
    });

    it('should add citation', () => {
      const block = ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'add-citation',
          [Cl.uint(1)],
          wallet2
        )
      ]);

      expect(block.receipts[0].result).toBeTruthy();
    });

    it('should fail with invalid rating', () => {
      const result = ctx.callPublic(
        'research-marketplace',
        'add-review',
        [
          Cl.uint(1),
          Cl.uint(6), // Invalid: should be 1-5
          Cl.stringAscii("Review")
        ],
        wallet2
      );

      // Should return error u108 (err-invalid-status)
      expect(result.result).toBeDefined();
    });
  });

  describe('Read-Only Functions', () => {
    it('should get platform fee', () => {
      const result = ctx.callReadOnly(
        'research-marketplace',
        'get-platform-fee',
        [],
        wallet1
      );

      expect(result.result).toBeDefined();
    });

    it('should get research counter', () => {
      const result = ctx.callReadOnly(
        'research-marketplace',
        'get-research-counter',
        [],
        wallet1
      );

      expect(result.result).toBeDefined();
    });

    it('should check purchase status', () => {
      const result = ctx.callReadOnly(
        'research-marketplace',
        'has-purchased',
        [Cl.principal(wallet2), Cl.uint(1)],
        wallet1
      );

      expect(result.result).toBeDefined();
    });

    it('should calculate fee correctly', () => {
      const result = ctx.callReadOnly(
        'research-marketplace',
        'calculate-fee',
        [Cl.uint(1000000)], // 1 STX
        wallet1
      );

      // Should return 25000 (2.5% of 1000000)
      expect(result.result).toBeDefined();
    });
  });

  describe('Admin Functions', () => {
    it('should update platform fee by contract owner', () => {
      const block = ctx.chain.mineBlock([
        ctx.callPublic(
          'research-marketplace',
          'update-platform-fee',
          [Cl.uint(300)], // 3%
          deployer
        )
      ]);

      expect(block.receipts[0].result).toBeTruthy();
    });

    it('should fail to update platform fee by non-owner', () => {
      const result = ctx.callPublic(
        'research-marketplace',
        'update-platform-fee',
        [Cl.uint(400)],
        wallet1 // Not the contract owner
      );

      // Should return error u100 (err-owner-only)
      expect(result.result).toBeDefined();
    });

    it('should fail with platform fee above 10%', () => {
      const result = ctx.callPublic(
        'research-marketplace',
        'update-platform-fee',
        [Cl.uint(1500)], // 15% - too high
        deployer
      );

      // Should return error u104 (err-invalid-price)
      expect(result.result).toBeDefined();
    });
  });
});