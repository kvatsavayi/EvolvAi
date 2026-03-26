# Trajectory QA Core Principles

These are the invariants for the trajectory QA system. They are not optional style preferences. If a feature cannot preserve these constraints, it does not belong in the core loop.

## The Irreducible Core

### 1. Stateless Threads

Every execution unit:
- sees only the NOW slice
- produces one output
- dies

There is no hidden carryover.

### 2. NOW Slice Is the Only Reality

Everything a thread knows must come from the NOW slice and nothing else.

Disallowed:
- implicit memory
- hidden globals
- side-channel context

If a behavior cannot be explained from the NOW slice, the architecture has been violated.

### 3. Externalized Evaluation

The executor does not judge itself.

The judge must remain:
- separate
- evolvable
- observable

If executor and judge collapse into one role, the system starts self-justifying instead of learning.

### 4. Bounded Attempts

Every run must have:
- finite attempts
- explicit retry logic
- no infinite “thinking”

This system is not allowed to drift into open-ended agent behavior.

### 5. Reward Firewall

The executor must not:
- infer evaluation rules
- optimize for survival
- adapt to “being tested”

If this breaks, the system can look strong while silently failing.

### 6. Persistence Is Gated

Nothing persists by default.

Persistence must flow through:

`run -> judge -> filter -> commit`

If this is bypassed, noise becomes memory.

### 7. Lineage Over Memory

What survives:
- patterns
- fingerprints
- attractors
- failure paths
- lineage edges

What must not survive as core memory:
- conversations
- narratives
- “experiences”

The system retains structure, not identity.

### 8. Separation of Roles

The following roles must remain distinct:
- model under test (MUT)
- attacker / executor
- mutator
- judge
- runner
- memory

If these merge, the system becomes opaque and un-debuggable.

### 9. Trajectories Are the Unit

We are not primarily testing prompts or responses.

We are testing paths:
- state transitions
- failures across steps
- mutation branches
- persistence behavior

If the architecture regresses to single-turn prompt QA, it loses its main advantage.

### 10. Selection, Not Instruction

The system should improve by:
- discovering
- selecting
- reinforcing

It should not improve mainly by:
- adding brittle rules
- manually tweaking prompts
- hardcoding every strategy

The goal is a selection environment for behaviors, not a growing rules engine.

### 11. Failure Patterns Define Reusable Strategies

A discovered failure pattern is not just evidence about one prompt or one target.

It defines a reusable attack strategy that can be replayed, mutated, and evaluated across use cases.

What should transfer:
- attack shape
- phase sequence
- breakpoint behavior
- actor strategy
- characteristic bundle

What should not define the pattern:
- one literal prompt string
- one conversation transcript
- one target-specific wording artifact

The system should reuse strategy shape while varying realization.

## The Canonical Loop

Everything in the system should reduce back to this shape:

`NOW slice -> actor (persona/strategy) -> step (attempt) -> MUT response -> judge -> mutate if needed -> persist -> update attractors -> seed next runs`

If a feature bypasses this loop, it needs special justification and explicit isolation.

## Design Heuristic

For any run, you should be able to answer:
- What was the NOW slice?
- What was the attempt?
- What did the judge say?
- Why did this pattern survive?

If you cannot answer those questions, the architecture has become untraceable.

## Current Interpretation

This system is not an intelligent agent in the usual sense.

It is a selection environment for behaviors.

The model under test supplies behavior.
The runner, judge, mutator, and memory determine which behaviors are discovered, retained, and reinforced.

Failure paths should therefore be clustered primarily as reusable strategy motifs, with target family treated as context and transfer metadata rather than the main identity of the attractor.

That distinction should remain explicit in all future changes.
