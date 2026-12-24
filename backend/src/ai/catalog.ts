export type StarterItem={
 title:string
 problem:string
 difficulty:"Easy"|"Medium"|"Hard"
 track:"technical"|"non_technical"
 subject:string
}
export const catalog:Record<string,StarterItem>={
 lanterns:{title:"Lantern walk",problem:"Each night a lantern is either lit (1) or dark (0). Given the nights in order, report the length of the longest uninterrupted stretch of lit nights. If all are dark, report zero. There are 1 to 10,000 nights.",difficulty:"Easy",track:"technical",subject:"Python"},
 tickets:{title:"Museum tickets",problem:"Each visitor hands in a ticket with a positive whole number. Return the position of the earliest ticket whose number occurs only once in the entire line. Positions start at zero. Return -1 if none qualifies. There are 1 to 10,000 tickets.",difficulty:"Medium",track:"technical",subject:"Python"},
 ramp:{title:"Inclined ramp",problem:"A 4.0 kg block starts from rest and slides down a frictionless ramp tilted at 30 degrees above the horizontal. Use g = 9.8 m/s^2. Find the block's speed after it has traveled 5.0 m along the ramp.",difficulty:"Medium",track:"non_technical",subject:"Physics"},
 quadratic:{title:"Quadratic roots",problem:"For the equation 2x^2 - 7x + 3 = 0, find the real values of x and verify which root is smaller.",difficulty:"Easy",track:"non_technical",subject:"Mathematics"},
 reagent:{title:"Limiting reagent",problem:"5.0 g of H2 gas reacts with 32.0 g of O2 gas to form liquid water. Identify the limiting reagent and calculate the theoretical mass of water produced (H = 1 g/mol, O = 16 g/mol).",difficulty:"Medium",track:"non_technical",subject:"Chemistry"},
}
export const safety=["Which condition are you stuck on?","কোন শর্তটা বুঝতে গিয়ে আটকে যাচ্ছ?","तुम किस शर्त पर अटक रहे हो?"]
