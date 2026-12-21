import { useState, useEffect, useRef } from "react";
import { Sparkles, RotateCcw, Award, Lightbulb } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getCulturalCardsForMemoryMatch, type NERState } from "@/lib/nerCulturalRepository";
import { useI18n } from "@/lib/i18n";
import { motion } from "motion/react";

interface Card {
  id: number;
  icon: string;
  name: string;
  flipped: boolean;
  matched: boolean;
}

const THEMED_DECKS: Array<{ theme: string; icons: Array<{ icon: string; name: string }> }> = [
  {
    theme: "Garden & Nature",
    icons: [
      { icon: "🪷", name: "Lotus" },
      { icon: "🌹", name: "Rose" },
      { icon: "🌻", name: "Sunflower" },
      { icon: "🌼", name: "Marigold" },
      { icon: "🍃", name: "Betel Leaf" },
      { icon: "🌳", name: "Banyan Tree" },
      { icon: "💮", name: "Jasmine" },
      { icon: "🌾", name: "Golden Paddy" },
      { icon: "🪴", name: "Tulsi Plant" },
    ],
  },
  {
    theme: "Morning & Kitchen",
    icons: [
      { icon: "☕", name: "Chai Cup" },
      { icon: "🪔", name: "Brass Diya" },
      { icon: "🔔", name: "Puja Bell" },
      { icon: "🫖", name: "Tea Kettle" },
      { icon: "🥣", name: "Kheer Bowl" },
      { icon: "🍽️", name: "Thali" },
      { icon: "🥄", name: "Brass Spoon" },
      { icon: "🥛", name: "Warm Milk" },
      { icon: "🍯", name: "Wild Honey" },
    ],
  },
  {
    theme: "Heritage & Fruits",
    icons: [
      { icon: "🥭", name: "Alphonso Mango" },
      { icon: "🍎", name: "Kashmiri Apple" },
      { icon: "🍌", name: "Banana" },
      { icon: "🥥", name: "Coconut" },
      { icon: "🍋", name: "Assam Lemon" },
      { icon: "🫐", name: "Jamun" },
      { icon: "🥜", name: "Cashew Nut" },
      { icon: "🟡", name: "Motichoor Laddoo" },
      { icon: "🍥", name: "Hot Jalebi" },
    ],
  },
  {
    theme: "Birds & Animals",
    icons: [
      { icon: "🦚", name: "Royal Peacock" },
      { icon: "🕊️", name: "Peaceful Dove" },
      { icon: "🐘", name: "Gentle Elephant" },
      { icon: "🐄", name: "Sacred Cow" },
      { icon: "🦌", name: "Spotted Deer" },
      { icon: "🦋", name: "Colorful Butterfly" },
      { icon: "🦜", name: "Talking Parrot" },
      { icon: "🐟", name: "River Fish" },
      { icon: "🐇", name: "White Rabbit" },
    ],
  },
  {
    theme: "Traditional Art & Music",
    icons: [
      { icon: "🥁", name: "Bihu Dhol" },
      { icon: "🪈", name: "Bansuri Flute" },
      { icon: "🪕", name: "Sitar" },
      { icon: "🐚", name: "Sacred Conch" },
      { icon: "🏵️", name: "Rangoli Pattern" },
      { icon: "💐", name: "Floral Garland" },
      { icon: "🪭", name: "Hand Fan" },
      { icon: "🧵", name: "Eri Silk Spool" },
      { icon: "🎨", name: "Alpana Paint" },
    ],
  },
  {
    theme: "Sky & Celebrations",
    icons: [
      { icon: "☀️", name: "Golden Sun" },
      { icon: "🌙", name: "Crescent Moon" },
      { icon: "⭐", name: "Bright Star" },
      { icon: "🌈", name: "Monsoon Rainbow" },
      { icon: "🪁", name: "Sankranti Kite" },
      { icon: "☁️", name: "Silver Cloud" },
      { icon: "🏮", name: "Diwali Lantern" },
      { icon: "🎇", name: "Sparkler" },
      { icon: "👑", name: "Royal Mukut" },
    ],
  },
];

export function MemoryCardMatch({
  onComplete,
  level = 1,
  nerState = "all",
  cycleNumber = 1,
  cycleSeed = 0,
  includePersonalContent = false,
}: {
  onComplete: (score: number, total: number, extra?: any) => void;
  level?: number;
  nerState?: string;
  cycleNumber?: number;
  cycleSeed?: number;
  adaptiveDifficulty?: string;
  includePersonalContent?: boolean;
}) {
  const { lang, gameStrings } = useI18n();
  const isHi = lang === "hi";
  const [cards, setCards] = useState<Card[]>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [hintIndices, setHintIndices] = useState<number[]>([]);
  const [matches, setMatches] = useState<number>(0);
  const [moves, setMoves] = useState<number>(0);
  const [mismatches, setMismatches] = useState<number>(0);
  const [isCompleted, setIsCompleted] = useState<boolean>(false);
  const startTimeRef = useRef<number>(Date.now());
  const timeoutsRef = useRef<any[]>([]);
  const isEvaluatingRef = useRef<boolean>(false);
  const isSubmittedRef = useRef<boolean>(false);

  const pairCount = level <= 5 ? 3 : level <= 10 ? 4 : level <= 15 ? 5 : level <= 20 ? 6 : level <= 25 ? 7 : 8;
  const themeIndex = (level - 1 + (cycleNumber - 1) * 2) % THEMED_DECKS.length;
  const currentTheme = THEMED_DECKS[themeIndex] || THEMED_DECKS[0]!;

  const clearAllTimeouts = () => {
    timeoutsRef.current.forEach((t) => clearTimeout(t));
    timeoutsRef.current = [];
  };

  const initGame = () => {
    clearAllTimeouts();
    isEvaluatingRef.current = false;
    isSubmittedRef.current = false;

    const cultural = includePersonalContent
      ? getCulturalCardsForMemoryMatch((nerState as NERState) || "all", pairCount)
      : [];
    const offset = ((level - 1) * 2 + (cycleNumber - 1) * 3) % Math.max(1, currentTheme.icons.length);
    const rotatedIcons = [...currentTheme.icons.slice(offset), ...currentTheme.icons.slice(0, offset)];
    const activeIcons = cultural.length >= pairCount ? cultural : rotatedIcons.slice(0, pairCount);

    const deck: Card[] = [];
    let id = 0;
    activeIcons.forEach((item) => {
      deck.push({ id: id++, icon: item.icon, name: item.name, flipped: false, matched: false });
      deck.push({ id: id++, icon: item.icon, name: item.name, flipped: false, matched: false });
    });
    deck.sort(() => Math.random() - 0.5);
    setCards(deck);
    setSelected([]);
    setHintIndices([]);
    setMatches(0);
    setMoves(0);
    setMismatches(0);
    setIsCompleted(false);
    startTimeRef.current = Date.now();
  };

  useEffect(() => {
    initGame();
    return () => clearAllTimeouts();
  }, [level, nerState, cycleNumber, includePersonalContent]);

  const handleShowHint = () => {
    const unmatched = cards
      .map((card, idx) => ({ card, idx }))
      .filter((x) => !x.card.matched);
    if (unmatched.length < 2) return;
    const first = unmatched[0]!;
    const partner = unmatched.find(
      (x) => x.idx !== first.idx && x.card.icon === first.card.icon
    );
    if (!partner) return;
    setHintIndices([first.idx, partner.idx]);
    const ht = setTimeout(() => setHintIndices([]), 2200);
    timeoutsRef.current.push(ht);
  };

  const handleCardClick = (index: number) => {
    if (isEvaluatingRef.current) return;
    const card = cards[index];
    if (!card || card.flipped || card.matched || selected.length >= 2) return;

    const newCards = [...cards];
    newCards[index] = { ...card, flipped: true };
    setCards(newCards);

    const newSelected = [...selected, index];
    setSelected(newSelected);

    if (newSelected.length === 2) {
      isEvaluatingRef.current = true;
      const nextMoves = moves + 1;
      setMoves(nextMoves);
      const [firstIdx, secondIdx] = newSelected;
      if (firstIdx === undefined || secondIdx === undefined) {
        isEvaluatingRef.current = false;
        return;
      }
      const firstCard = newCards[firstIdx];
      const secondCard = newCards[secondIdx];
      if (!firstCard || !secondCard) {
        isEvaluatingRef.current = false;
        return;
      }

      if (firstCard.icon === secondCard.icon) {
        // Matched!
        const matchTimer = setTimeout(() => {
          setCards((prev) => {
            return prev.map((item, itemIndex) =>
              itemIndex === firstIdx || itemIndex === secondIdx ? { ...item, matched: true } : item
            );
          });
          setMatches((prev) => {
            const nextMatches = prev + 1;
            if (nextMatches === pairCount && !isSubmittedRef.current) {
              isSubmittedRef.current = true;
              setIsCompleted(true);
              const elapsedMs = Math.max(2000, Date.now() - startTimeRef.current);
              const accuracy = Math.max(10, Math.min(100, Math.round((pairCount / nextMoves) * 100)));
              onComplete(pairCount, pairCount, {
                gameType: "memory",
                accuracy,
                responseTimeMs: Math.round(elapsedMs / pairCount),
                attempts: nextMoves,
                errors: Math.max(0, nextMoves - pairCount),
              });
            }
            return nextMatches;
          });
          setSelected([]);
          isEvaluatingRef.current = false;
        }, 500);
        timeoutsRef.current.push(matchTimer);
      } else {
        // Mismatch
        setMismatches((m) => m + 1);
        const flipTimer = setTimeout(() => {
          setCards((prev) => {
            return prev.map((item, itemIndex) =>
              itemIndex === firstIdx || itemIndex === secondIdx ? { ...item, flipped: false } : item
            );
          });
          setSelected([]);
          isEvaluatingRef.current = false;
        }, 800);
        timeoutsRef.current.push(flipTimer);
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-secondary/40 p-4">
        <div>
          <h3 className="text-xl font-bold text-foreground">
            {lang === "gu" ? "ગેમ ૧: મેમરી કાર્ડ મેચ" : lang === "hi" ? "गेम 1: मेमोरी कार्ड मैच" : "Game 1: Memory Card Match"} ({gameStrings?.level || "Level"} {level} {gameStrings?.of || "of"} 30)
          </h3>
          <p className="text-sm text-muted-foreground">
            {gameStrings?.instructions?.cardMatch || "Tap any two cards to find matching pairs."} ({pairCount} {gameStrings?.pairs || "pairs"}).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          <span className="rounded-xl bg-card px-4 py-2 font-bold shadow-xs">
            {gameStrings?.pairs || "Pairs"}: {matches} / {pairCount}
          </span>
          {!isCompleted && (
            <Button
              variant="outline"
              onClick={handleShowHint}
              className="min-h-11 gap-2 font-bold border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 cursor-pointer"
              aria-label={isHi ? "जोड़ी का संकेत दिखाएँ" : "Show a gentle hint for a matching pair"}
            >
              <Lightbulb className="h-4 w-4" aria-hidden="true" />
              {isHi ? "संकेत" : "Hint"}
            </Button>
          )}
          <Button variant="outline" onClick={initGame} className="min-h-11 gap-2 cursor-pointer">
            <RotateCcw className="h-4 w-4" aria-hidden="true" /> {gameStrings?.reset || "Reset"}
          </Button>
        </div>
      </div>

      {isCompleted ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.25 }}
          className="rounded-3xl border border-success/30 bg-success/10 p-8 text-center space-y-4"
        >
          <Award className="mx-auto h-16 w-16 text-success" />
          <h4 className="text-3xl font-extrabold text-foreground">
            {gameStrings?.wellDone || "Well done! Excellent effort!"}
          </h4>
          <p className="text-lg text-muted-foreground">
            {lang === "gu"
              ? `તમે ${moves} વારમાં બધી ${pairCount} જોડીઓ શોધી લીધી.`
              : lang === "hi"
              ? `आपने ${moves} चालों में सभी ${pairCount} जोड़े ढूंढ लिए।`
              : `You found all ${pairCount} pairs in ${moves} turns.`}
          </p>
          <Button size="lg" onClick={initGame} className="gap-2 font-bold px-8 py-6 text-lg cursor-pointer">
            <Sparkles className="h-5 w-5" /> {gameStrings?.restart || "Play Again"}
          </Button>
        </motion.div>
      ) : (
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 sm:gap-4 max-w-2xl mx-auto" role="group" aria-label={isHi ? "मेमोरी कार्ड ग्रिड" : "Memory matching cards"}>
          {cards.map((card, idx) => {
            const isHinted = hintIndices.includes(idx);
            const revealed = card.flipped || card.matched;
            return (
              <motion.button
                key={card.id}
                type="button"
                whileHover={card.matched ? undefined : { scale: 1.03 }}
                whileTap={card.matched ? undefined : { scale: 0.94 }}
                onClick={() => handleCardClick(idx)}
                aria-pressed={revealed}
                aria-label={
                  card.matched
                    ? `${card.name} — ${isHi ? "जोड़ी बन गई" : "matched"}`
                    : card.flipped
                      ? `${card.name} — ${isHi ? "खुला कार्ड" : "revealed"}`
                      : isHinted
                        ? isHi ? `कार्ड ${idx + 1} — संकेत हाइलाइट` : `Card ${idx + 1} — hint highlighted`
                        : isHi ? `कार्ड ${idx + 1} — पलटें` : `Card ${idx + 1} — tap to flip`
                }
                className={`min-h-24 sm:min-h-28 rounded-2xl border-2 text-4xl flex flex-col items-center justify-center gap-1 transition-all duration-300 font-sans cursor-pointer focus-visible:ring-4 focus-visible:ring-ring ${
                  card.matched
                    ? "bg-emerald-50 border-emerald-400 text-emerald-950 scale-95 opacity-90"
                    : isHinted
                      ? "bg-amber-50 border-amber-500 ring-4 ring-amber-200 shadow-md"
                      : card.flipped
                        ? "bg-card border-primary shadow-md scale-100"
                        : "bg-primary/15 hover:bg-primary/25 border-primary/40"
                }`}
              >
                <span aria-hidden="true">{revealed ? card.icon : "✨"}</span>
                {revealed && (
                  <span className="text-xs font-bold leading-tight text-foreground px-1">
                    {card.name}
                  </span>
                )}
              </motion.button>
            );
          })}
        </div>
      )}
    </div>
  );
}
