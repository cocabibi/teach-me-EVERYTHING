import { useId, useState } from "react";
import { cx } from "@/lib/util";
import { Button } from "@/components/ui";

const parts = [
  {
    name: "Nucleus",
    x: 235,
    y: 166,
    color: "#c0abff",
    clue: "Where is most of the cell’s DNA kept?",
    text: "The purple compartment holds most of the DNA. When the cell needs a protein, it copies the relevant instructions into a message that can leave through a pore.",
  },
  {
    name: "Ribosomes",
    x: 362,
    y: 106,
    color: "#ffdf75",
    clue: "Which tiny structures put proteins together?",
    text: "The yellow dots read those messages and join amino acids into proteins. Some float freely. Others sit on the folded membranes beside the nucleus.",
  },
  {
    name: "Rough ER",
    x: 377,
    y: 166,
    color: "#80c6ff",
    clue: "Which folded membranes are dotted with ribosomes?",
    text: "ER stands for endoplasmic reticulum. Proteins made by the attached ribosomes can enter these folds, where they start taking shape before moving on.",
  },
  {
    name: "Golgi apparatus",
    x: 471,
    y: 224,
    color: "#ff9ebe",
    clue: "Where are many proteins sorted and packed for delivery?",
    text: "These pink stacks modify and sort proteins. Small bubbles called vesicles carry them to other parts of the cell or to its surface.",
  },
  {
    name: "Mitochondrion",
    x: 159,
    y: 260,
    color: "#ffab68",
    clue: "Which bean-shaped part makes much of the cell’s ATP?",
    text: "The orange folds give it more room to make ATP, a molecule that supplies energy for jobs like moving materials across the cell membrane.",
  },
  {
    name: "Cell membrane",
    x: 528,
    y: 116,
    color: "#56e6cc",
    clue: "What controls what enters and leaves the cell?",
    text: "The thin outer boundary separates the inside from the outside. Some substances pass through easily. Others need special proteins that act like doors.",
  },
];

export function Cell() {
  const [index, select] = useState(0);
  const [find, setFind] = useState(false);
  const [tried, setTried] = useState<number | null>(null);
  const id = useId();
  const part = parts[index];
  const revealed = !find || tried === index;
  const choose = (i: number) => (find ? setTried(i) : select(i));
  const next = () => {
    select((index + 1) % parts.length);
    setTried(null);
  };
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold">Inside an animal cell</h3>
        <Button
          size="sm"
          onClick={() => {
            setFind(!find);
            setTried(null);
          }}
        >
          {find ? "Explore freely" : "Find the part"}
        </Button>
      </div>
      <p className="mt-2 text-sm text-dim">
        {find ? part.clue : "Select a numbered part, or follow the journey from DNA to a finished protein."}
      </p>
      <svg viewBox="0 0 600 348" className="mx-auto block w-full max-w-[660px]" aria-label="Simplified animal cell">
        <defs>
          <radialGradient id={id + "body"}>
            <stop stopColor="#1e5c71" />
            <stop offset="1" stopColor="#092635" />
          </radialGradient>
          <radialGradient id={id + "core"} cx=".3" cy=".3" r=".85">
            <stop stopColor="#aa84ef" />
            <stop offset="1" stopColor="#402478" />
          </radialGradient>
          <g id={id + "mito"}>
            <path d="M-47 0 Q-42 -27 -12 -21 C14 -15 27 -36 43 -13 S22 26 -3 17 Q-51 27 -47 0" fill="#af5531" stroke="#ffb56c" strokeWidth="4" />
            <path d="M-40 3 Q-33 -25 -26 0 T-12 -3 T2 1 T16 -5 T31 -5 L37 -9" stroke="#ffcf8b" strokeWidth="4" fill="none" />
          </g>
        </defs>
        <path
          d="M62 146C95 43 232 13 341 32 S553 78 551 178 S446 330 327 314 S178 350 97 283 Q25 224 62 146Z"
          fill={"url(#" + id + "body)"}
          stroke="#5edec9"
          strokeWidth="8"
        />
        <path
          d="M68 148C100 51 231 21 340 40 S545 87 543 178 S446 321 327 306 S180 342 103 277 Q34 220 68 148Z"
          fill="none"
          stroke="#46b8ad"
          strokeWidth="3"
          strokeDasharray="2 5"
        />
        {Array.from({ length: 94 }, (_, i) => (
          <circle
            key={i}
            cx={300 + Math.cos(i * 23) * ((i * 47) % 212)}
            cy={175 + Math.sin(i * 17) * ((i * 31) % 117)}
            r={1 + (i % 3)}
            fill={i % 4 ? "#7ad4d9" : "#fdee83"}
            opacity=".45"
          />
        ))}
        <use href={"#" + id + "mito"} transform="translate(159 260) rotate(22)" />
        <use href={"#" + id + "mito"} transform="translate(433 89) rotate(28) scale(.82)" />
        <use href={"#" + id + "mito"} transform="translate(126 142) rotate(-50) scale(.73)" />
        <circle cx="235" cy="166" r="73" fill={"url(#" + id + "core)"} stroke="#ab88ff" strokeWidth="5" />
        <circle cx="235" cy="166" r="73" fill="none" stroke="#382864" strokeDasharray="5 24" strokeWidth="7" />
        {[0, 60, 120, 180, 240, 300].map((r) => (
          <path
            key={r}
            transform={"rotate(" + r + " 235 166)"}
            d="M206 117 Q222 143 233 117 T254 125 T276 132"
            stroke="#d8adff"
            opacity=".65"
            fill="none"
            strokeWidth="3"
          />
        ))}
        <circle cx="219" cy="174" r="26" fill="#472275" stroke="#dea7ff" strokeWidth="2" />
        {[0, 1, 2, 3].map((i) => (
          <g key={i} transform={"translate(" + i * 19 + " " + i * 5 + ")"}>
            <path d="M284 85 C329 110 339 183 311 208 S294 256 266 262" fill="none" stroke="#469bd3" strokeWidth="12" strokeLinecap="round" />
            <path
              d="M280 93 C325 118 335 191 307 216 S290 264 262 270"
              fill="none"
              stroke="#ffdf75"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray=".1 13"
            />
          </g>
        ))}
        {[0, 1, 2, 3, 4].map((i) => (
          <path
            key={i}
            transform={"translate(0 " + i * 12 + ")"}
            d="M422 189 Q458 221 499 184"
            stroke="#f58eb6"
            strokeWidth="8"
            strokeLinecap="round"
            fill="none"
          />
        ))}
        {[
          [413, 249],
          [459, 268],
          [430, 275],
          [487, 166],
          [401, 197],
          [144, 211],
          [185, 87],
          [369, 102],
          [354, 109],
          [362, 95],
          [358, 118],
        ].map(([x, y], i) => (
          <circle
            key={x}
            cx={x}
            cy={y}
            r={i < 7 ? 7 : 3}
            stroke={i < 7 ? "#dd97bc" : "#ffdf75"}
            strokeWidth="3"
            fill={i < 7 ? "#814560" : "#ffdf75"}
          />
        ))}
        {parts.map((p, i) => (
          <g
            key={p.name}
            role="button"
            tabIndex={0}
            aria-label={find ? "Part " + (i + 1) : p.name}
            className="cursor-pointer"
            onClick={() => choose(i)}
            onKeyDown={(e) => {
              if (["Enter", " "].includes(e.key)) {
                e.preventDefault();
                e.stopPropagation();
                choose(i);
              }
            }}
          >
            {revealed && index === i && <circle cx={p.x} cy={p.y} r="24" fill="none" stroke="white" strokeWidth="2" strokeDasharray="5 4" />}
            <circle cx={p.x} cy={p.y} r="16" fill="#080d18" stroke={p.color} strokeWidth="3" />
            <text x={p.x} y={p.y + 6} textAnchor="middle" fill="white" fontSize="17" fontWeight="700">
              {i + 1}
            </text>
          </g>
        ))}
      </svg>
      <div aria-live="polite" className="min-h-24 rounded-xl border border-line bg-black/40 p-4 text-sm leading-relaxed">
        {revealed ? (
          <>
            <strong style={{ color: part.color }}>
              {index + 1} · {part.name}
            </strong>
            <p className="mt-1">{part.text}</p>
          </>
        ) : tried === null ? (
          "Try a number on the diagram. This won’t affect your score."
        ) : (
          "That’s the " + parts[tried].name.toLowerCase() + ". " + parts[tried].text + " Try again."
        )}
      </div>
      <div className="mt-3 flex justify-end">
        <Button size="sm" onClick={next}>
          {find ? "Next clue" : "Next part"} →
        </Button>
      </div>
    </div>
  );
}
