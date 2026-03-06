pragma circom 2.0.0;

include "node_modules/circomlib/circuits/comparators.circom";

// Proves that GPA >= Threshold without revealing actual GPA.
// GPA is multiplied by 100 to avoid decimals (e.g., 3.55 = 355)
template GpaVerifier() {
    signal input gpa;         // private
    signal input threshold;   // public
    
    signal output isEligible;
    
    // We use a 16-bit comparator since Max GPA * 100 = 400 (< 65535)
    component geq = GreaterEqThan(16);
    
    geq.in[0] <== gpa;
    geq.in[1] <== threshold;
    
    isEligible <== geq.out;
    
    // Enforce that GPA must be >= threshold
    isEligible === 1;
}

// threshold is public, gpa is private (default)
component main {public [threshold]} = GpaVerifier();
