import type { ComponentAction } from "../builder/types";
import { ArenaCatalogReference } from "./ArenaCatalogReference";
import { ARENA_PICK_PARTS, arenaActionById, libraryIdOf } from "./arenaLibrary";
import { PartPicker } from "./ramp-strip/PartPicker";
import type { ArenaBattleAgent } from "./types";

type ArenaRosterPickerProps = {
  agents: ArenaBattleAgent[];
  selectedAgentId: string | null;
  onSelectAgent: (id: string | null) => void;
  onAddComponent: (action: ComponentAction) => void;
  onRemoveAgent: (id: string) => void;
  /** Open the value/ratings editor for a part. */
  onEditAgent: (id: string) => void;
  /** A running bench cannot be re-stocked mid-test. */
  disabled: boolean;
  /** True once the bench holds as many parts as the board has rungs. */
  full: boolean;
};

/**
 * Pick a component. That is the whole job.
 *
 * It is the workspace's own `ScrollerMenu` over the workspace's own unified
 * library — the same cards, the same 3D thumbnails, the same categories, the
 * same scroll. Not a second picker: a part should be presented identically
 * wherever you meet it, and two pickers would drift.
 *
 * That was already true, and it did not matter, because the reel was hidden
 * behind a button reading "Swap Champion Resistor". Three problems in one
 * control. It gated the only thing anyone opens this for behind an extra tap.
 * Its label was a sentence where a picture belongs — you cannot know what a
 * part is from its name, which is exactly why the workspace shows thumbnails.
 * And the name in it was an invented one, so the button asked you to swap
 * something you had never heard of.
 *
 * So the reel is simply here, open, scrolling, thumbnails and all. What is on
 * the bench is a line of small text underneath it, because that is a status
 * with two small actions on it, not a panel.
 */
export function ArenaRosterPicker({
  agents,
  selectedAgentId,
  onSelectAgent,
  onAddComponent,
  onRemoveAgent,
  onEditAgent,
  disabled,
  full,
}: ArenaRosterPickerProps) {
  const selected = agents.find((agent) => agent.id === selectedAgentId) ?? null;
  const selectedLibraryId = libraryIdOf(selected?.id);

  return (
    <section className="arena-roster">
      {/* Just the state of the bench. This used to explain the interaction
          ("Picking a part adds it · picking a part replaces X"), which is copy
          the reel demonstrates by doing it — and it was the longest line on the
          sheet for the least information. */}
      <p className="arena-roster__hint">{`${agents.length}/6 on the bench`}</p>

      {/* The family picker (Mitchell, 28 Nov 2026): one search box, every
          component in the catalogue grouped by type, branded parts first in
          each group, maker and part number on the row. It replaced the 3D
          reel here so the Arena's picker is the same one in every app. */}
      <PartPicker
        inline
        open
        parts={ARENA_PICK_PARTS}
        selected={selectedLibraryId ? [selectedLibraryId] : []}
        onPick={(id) => {
          const action = arenaActionById(id);
          if (action && !(disabled || (full && !selected))) onAddComponent(action);
        }}
      />

      <ArenaCatalogReference />

      {/* Selection is shared with the 3D scene: tapping a name here and tapping
          the part on the board are the same act, and both put the camera on it. */}
      <div className="arena-roster__chips">
        {agents.map((agent) => {
          const isSelected = agent.id === selectedAgentId;
          return (
            <span
              key={agent.id}
              className={`arena-roster__chip${isSelected ? " arena-roster__chip--selected" : ""}`}
            >
              <button
                type="button"
                className="arena-roster__chip-pick"
                onClick={() => onSelectAgent(isSelected ? null : agent.id)}
                aria-pressed={isSelected}
              >
                {agent.name}
              </button>
              {/* Edit sits between select and remove because that is the order
                  you use them in, and it is a separate target from both — on a
                  phone, "look at this part", "change this part" and "delete
                  this part" must never share a tap. */}
              <button
                type="button"
                className="arena-roster__chip-edit"
                onClick={() => onEditAgent(agent.id)}
                disabled={disabled}
                aria-label={`Edit ${agent.name}'s values and ratings`}
                title={`Edit ${agent.name}`}
              >
                ✎
              </button>
              <button
                type="button"
                className="arena-roster__chip-drop"
                onClick={() => onRemoveAgent(agent.id)}
                disabled={disabled || agents.length <= 1}
                aria-label={`Remove ${agent.name} from the bench`}
                title={
                  agents.length <= 1
                    ? "The bench needs at least one part"
                    : `Remove ${agent.name}`
                }
              >
                ✕
              </button>
            </span>
          );
        })}
      </div>
    </section>
  );
}
