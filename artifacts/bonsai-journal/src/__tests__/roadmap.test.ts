import { describe, expect, it } from "vitest";
import { BONSAI_STAGES } from "@/components/TreeForm";
import { countTreesAtStage, getRoadmapStages } from "@/lib/roadmap";

describe("roadmap data", () => {
  it("has four stages matching the Development Stage options", () => {
    const stages = getRoadmapStages();

    expect(stages).toHaveLength(4);
    expect(stages.map((stage) => stage.stage)).toEqual([1, 2, 3, 4]);
    expect(stages.map((stage) => stage.stageValue)).toEqual([...BONSAI_STAGES]);
  });

  it("counts only trees whose development stage exactly matches", () => {
    expect(
      countTreesAtStage(
        [
          { stage: "Establishment" },
          { stage: "Establishment " },
          { stage: "Trunk Development" },
          { stage: null },
        ],
        "Establishment",
      ),
    ).toBe(1);
  });
});
