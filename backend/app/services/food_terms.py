"""Word lists that spot allergens and diet conflicts in food names and recipe text.

Used for recipes only: on inventory names before the prompt, on the staples offered to the
LLM, and on the recipes it writes. Open Food Facts tags are better, but hand-typed food and
LLM text have none.

A word list can't know every food ("kibbeh"), so finding nothing never means "safe". It
does catch the obvious cases without trusting the LLM. Exceptions are part of the lists:
"coconut milk" isn't dairy, "gluten-free pasta" isn't gluten.
"""

import re
import unicodedata
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field

from app.models.dietary_profile import Allergen, DietaryProfile, DietaryRestriction
from app.services.spoilage import words

type _Phrase = tuple[str, ...]

# A qualifier such as "vegan" covers up to this many words after it: "gluten-free all-purpose
# flour", "vegan cream cheese". It stops at one of _BREAKS: "vegan sausage with butter".
_QUALIFIER_REACH = 3
_BREAKS = frozenset(
    "and or with in into on onto to until plus the a an of over then for from at by".split()
)
_NEGATIONS = frozenset({"no", "without"})  # cover only the very next word


@dataclass(frozen=True)
class Found:
    """Words of one group in a text, as written in the lists below."""

    conflicts: frozenset[str] = frozenset()
    safe: frozenset[str] = frozenset()  # there, but in a harmless form ("milk" in "oat milk")

    def __or__(self, other: "Found") -> "Found":
        return Found(self.conflicts | other.conflicts, self.safe | other.safe)


@dataclass(frozen=True)
class Group:
    terms: dict[_Phrase, str]  # normalised words -> as written in the list
    # Foods that usually contain it, but whose name also describes a finished dish: banana
    # pancakes can be flourless. Checked in ingredient names, not in titles and steps.
    dishes: dict[_Phrase, str] = field(default_factory=dict)
    safe: dict[_Phrase, str] = field(default_factory=dict)
    qualifiers: dict[_Phrase, str] = field(default_factory=dict)


def _phrases(text: str) -> dict[_Phrase, str]:
    """ "soy sauce, cookie" -> normalised phrases. The plural is added too because words()
    gives "cookies" and "cookie" different forms."""
    result = {}
    for term in filter(None, (part.strip() for part in text.split(","))):
        result[words(term)] = term
        result[words(term + "s")] = term
    return result


def _group(terms: str, dishes: str = "", safe: str = "", qualifiers: str = "") -> Group:
    return Group(_phrases(terms), _phrases(dishes), _phrases(safe), _phrases(qualifiers))


_VEGAN = "vegan, plant based"
_VEGGIE = _VEGAN + ", vegetarian, veggie, meat free, meatless, mock"

_MILK = _group(
    """milk, butter, cream, cheese, yogurt, yoghurt, ghee, whey, casein, lactose, dairy,
    buttermilk, custard, creme fraiche, half and half, kefir, quark, skyr, labneh, paneer,
    cheddar, mozzarella, parmesan, parmigiano, pecorino, feta, ricotta, mascarpone, brie,
    camembert, gouda, gruyere, emmental, provolone, halloumi, burrata, manchego, gorgonzola,
    roquefort, stilton, monterey jack, pepper jack, queso, queso fresco, cotija, bechamel,
    alfredo, gelato, dulce de leche, pesto, tzatziki""",
    dishes="ice cream, milkshake, cheesecake, cheeseburger, quiche, pizza, lasagna, lasagne",
    safe="""coconut milk, almond milk, oat milk, soy milk, soya milk, rice milk, cashew milk,
    hemp milk, pea milk, nut milk, hazelnut milk, macadamia milk, coconut cream,
    cream of coconut, coconut yogurt, coconut yoghurt, almond yogurt, soy yogurt, oat cream,
    soy cream, cashew cream, cashew cheese, peanut butter, almond butter, cashew butter,
    nut butter, hazelnut butter, seed butter, sunflower butter, coconut butter, cocoa butter,
    cacao butter, apple butter, pumpkin butter, butter bean, butter lettuce, cream of tartar""",
    qualifiers=_VEGAN + ", dairy free, non dairy, milk free",
)
_EGGS = _group(
    "egg, mayonnaise, mayo, meringue, aioli, hollandaise, custard, eggnog, albumen, carbonara",
    dishes="omelette, omelet, frittata, quiche, egg noodle, pancake, waffle, brioche, sponge cake",
    safe="flax egg, chia egg, egg replacer",
    qualifiers=_VEGAN + ", egg free, eggless",
)
_FISH = _group(
    """fish, seafood, salmon, tuna, cod, haddock, tilapia, trout, sardine, anchovy, mackerel,
    halibut, sea bass, bass, snapper, catfish, pollock, herring, kipper, monkfish, swordfish,
    lemon sole, dover sole, flounder, grouper, perch, carp, eel, mahi mahi, barramundi, surimi,
    caviar, roe, bonito, dashi, worcestershire, caesar dressing""",
    dishes="sushi, bouillabaisse, chowder, paella",
    qualifiers=_VEGGIE + ", fish free",
)
_CRUSTACEANS = _group(
    """shrimp, prawn, crab, lobster, crayfish, crawfish, langoustine, krill, scampi, surimi,
    shellfish, seafood, crustacean""",
    dishes="bouillabaisse, paella, bisque",
    safe="crab apple",
    qualifiers=_VEGGIE + ", shellfish free",
)
_MOLLUSCS = _group(
    """mussel, clam, oyster, scallop, squid, octopus, calamari, cuttlefish, cockle, abalone,
    whelk, snail, escargot, shellfish, seafood, mollusc, mollusk""",
    dishes="bouillabaisse, paella, clam chowder",
    safe="oyster mushroom, oyster cracker",
    qualifiers=_VEGGIE + ", shellfish free",
)
_PEANUTS = _group(
    "peanut, groundnut, ground nut, monkey nut, satay, nut",
    safe="""tree nut, pine nut, brazil nut, cashew nut, macadamia nut, pecan nut, hazel nut,
    pistachio nut, tiger nut, nut milk""",
    qualifiers="peanut free, nut free",
)
_NUTS = _group(
    """nut, almond, cashew, walnut, pecan, pistachio, hazelnut, macadamia, chestnut, praline,
    marzipan, nutella, frangipane, amaretto, amaretti, gianduja, pesto, dukkah""",
    dishes="baklava, macaron, nougat, granola, muesli",
    safe="water chestnut, chestnut mushroom, tiger nut, ground nut, monkey nut",
    qualifiers="nut free",
)
_SOY = _group(
    """soy, soya, soybean, tofu, tempeh, miso, edamame, tamari, teriyaki, hoisin, ponzu, natto,
    bean curd, textured vegetable protein, tvp""",
    qualifiers="soy free, soya free",
)
_CELERY = _group(
    """celery, celeriac, mirepoix, vegetable stock, vegetable broth, veggie broth, bouillon,
    stock cube""",
    qualifiers="celery free",
)
_MUSTARD = _group("mustard, dijon, piccalilli, curry powder", qualifiers="mustard free")
_SESAME = _group(
    """sesame, tahini, hummus, houmous, halva, zaatar, za atar, gomasio, dukkah, furikake,
    baba ganoush, everything bagel, everything seasoning""",
    dishes="falafel",
    qualifiers="sesame free",
)
_SULPHITES = _group(
    """wine, sulphite, sulfite, champagne, prosecco, sherry, marsala, vermouth, balsamic, cider,
    dried fruit, dried apricot, dried mango, sultana, golden raisin""",
    qualifiers="sulphite free, sulfite free, unsulphured, unsulfured",
)
_LUPIN = _group("lupin, lupine, lupini", qualifiers="lupin free")
_GLUTEN = _group(
    """gluten, wheat, flour, bread, breaded, breadcrumb, panko, crouton, pasta, noodle,
    spaghetti, penne, macaroni, fusilli, linguine, fettuccine, tagliatelle, rigatoni, farfalle,
    orzo, ravioli, tortellini, gnocchi, couscous, bulgur, semolina, durum, seitan, barley, rye,
    spelt, farro, kamut, triticale, freekeh, malt, beer, lager, ale, baguette, ciabatta,
    focaccia, sourdough, bagel, bun, brioche, croissant, flatbread, pita, pitta, naan, chapati,
    roti, tortilla, filo, phyllo, puff pastry, udon, ramen, soba, wonton, soy sauce, teriyaki,
    hoisin, oat, oatmeal, granola, muesli, graham, matzo""",
    dishes="""crumb, dough, pastry, pie crust, pizza, cracker, biscuit, cookie, cake, pancake,
    waffle, muffin, brownie, doughnut, donut, cornbread, shortbread, gingerbread, stuffing,
    dumpling, gyoza, spring roll, egg roll, cereal, lasagna, lasagne, roux, bechamel, pretzel""",
    safe="""rice flour, corn flour, almond flour, coconut flour, chickpea flour, gram flour,
    buckwheat flour, tapioca flour, potato flour, cassava flour, rice noodle, glass noodle,
    cellophane noodle, kelp noodle, shirataki noodle, zucchini noodle, courgette noodle,
    sweet potato noodle, rice pasta, corn pasta, lentil pasta, chickpea pasta, corn tortilla,
    tortilla chip, rice cake, potato cake, rice cracker, ginger beer, root beer, ginger ale""",
    qualifiers="gluten free, gf",
)
_MEAT = _group(
    """meat, beef, pork, chicken, turkey, duck, goose, lamb, mutton, veal, venison, rabbit, goat,
    bison, quail, pheasant, poultry, bacon, ham, sausage, salami, pepperoni, prosciutto,
    pancetta, guanciale, chorizo, nduja, mortadella, bologna, pastrami, speck, bratwurst,
    kielbasa, frankfurter, hot dog, jerky, steak, brisket, sirloin, ribeye, short rib, spare rib,
    meatball, liver, kidney, oxtail, tripe, foie gras, black pudding, lard, suet, tallow,
    gelatin, gelatine, bone broth""",
    dishes="hamburger, cheeseburger, bolognese, carnitas",
    safe="""kidney bean, goat cheese, goat milk, goat yogurt, duck egg, goose egg, quail egg,
    duck sauce, beef tomato, cauliflower steak, cabbage steak, tofu steak, mushroom steak,
    mushroom jerky, coconut bacon, tempeh bacon""",
    qualifiers=_VEGGIE,
)
_PORK = _group(
    """pork, bacon, ham, prosciutto, pancetta, guanciale, speck, lard, chorizo, nduja, salami,
    pepperoni, mortadella, sausage, bratwurst, kielbasa, hot dog, black pudding, gelatin,
    gelatine""",
    dishes="carnitas",
    safe="""turkey bacon, beef bacon, lamb bacon, turkey ham, turkey sausage, beef sausage,
    lamb sausage, chicken sausage, beef salami, beef chorizo, beef pepperoni, turkey pepperoni,
    beef hot dog, turkey hot dog, coconut bacon, tempeh bacon""",
    qualifiers=_VEGGIE + ", halal, kosher",
)
_ALCOHOL = _group(
    """alcohol, wine, beer, lager, ale, stout, rum, vodka, whiskey, whisky, bourbon, brandy,
    cognac, sake, mirin, sherry, marsala, vermouth, liqueur, tequila, gin, champagne, prosecco,
    hard cider, amaretto, kirsch""",
    safe="""wine vinegar, red wine vinegar, white wine vinegar, rice wine vinegar, ginger beer,
    root beer, ginger ale, for the sake""",
    qualifiers="alcohol free, non alcoholic, halal",
)
_HONEY = _group("honey", qualifiers=_VEGAN)
_NOT_KOSHER = _group("catfish, eel, shark, rabbit", qualifiers=_VEGGIE + ", kosher")

ALLERGEN_GROUPS: dict[Allergen, tuple[Group, ...]] = {
    Allergen.GLUTEN: (_GLUTEN,),
    Allergen.CRUSTACEANS: (_CRUSTACEANS,),
    Allergen.EGGS: (_EGGS,),
    Allergen.FISH: (_FISH,),
    Allergen.PEANUTS: (_PEANUTS,),
    Allergen.SOYBEANS: (_SOY,),
    Allergen.MILK: (_MILK,),
    Allergen.NUTS: (_NUTS,),
    Allergen.CELERY: (_CELERY,),
    Allergen.MUSTARD: (_MUSTARD,),
    Allergen.SESAME_SEEDS: (_SESAME,),
    Allergen.SULPHITES: (_SULPHITES,),
    Allergen.LUPIN: (_LUPIN,),
    Allergen.MOLLUSCS: (_MOLLUSCS,),
}

_ANIMALS = (_MEAT, _FISH, _CRUSTACEANS, _MOLLUSCS)
RESTRICTION_GROUPS: dict[DietaryRestriction, tuple[Group, ...]] = {
    DietaryRestriction.VEGETARIAN: _ANIMALS,
    DietaryRestriction.VEGAN: (*_ANIMALS, _MILK, _EGGS, _HONEY),
    DietaryRestriction.GLUTEN_FREE: (_GLUTEN,),
    DietaryRestriction.DAIRY_FREE: (_MILK,),
    # Words can only rule out what is never allowed. Whether meat was slaughtered correctly,
    # or meat and dairy are kept apart, isn't something a name says.
    DietaryRestriction.HALAL: (_PORK, _ALCOHOL),
    DietaryRestriction.KOSHER: (_PORK, _CRUSTACEANS, _MOLLUSCS, _NOT_KOSHER),
    # Nearly every plant would need listing. Item categories cover the inventory side.
    DietaryRestriction.CARNIVORE: (),
}


def groups_for(profile: DietaryProfile | None) -> tuple[Group, ...]:
    """Every group the user's strict diet and allergies rule out."""
    if profile is None:
        return ()
    groups: list[Group] = []
    # Values come back from the JSON columns as plain strings.
    for value in profile.restrictions:
        groups += RESTRICTION_GROUPS[DietaryRestriction(value)]
    for value in profile.allergens:
        groups += ALLERGEN_GROUPS[Allergen(value)]
    return tuple({id(group): group for group in groups}.values())


def scan(text: str, groups: Iterable[Group], *, prose: bool = False) -> Found:
    """The groups' words in `text`. prose=True (titles, steps) skips dish names."""
    segments = _segments(text)
    found = Found()
    for group in groups:
        for segment in segments:
            found |= _scan_segment(segment, group, prose)
    return found


def recipe_conflicts(
    groups: Sequence[Group], used_items: list[str], ingredients: list[str], prose: list[str]
) -> frozenset[str]:
    """What in a recipe breaks the user's diet.

    used_items are inventory names. dietary_rules has already judged them with better data
    than their name (a vegan label on "Cheddar slices"), so they aren't judged again. Their
    words are also fine in the prose, as are those of a harmless ingredient: with oat milk
    listed, "add the milk" means the oat milk."""
    conflicts: frozenset[str] = frozenset()
    for group in groups:  # one at a time: "milk" is only explained for the dairy group
        items = scan(" , ".join(used_items), [group])
        listed = scan(" , ".join(ingredients), [group])
        text = scan(" . ".join(prose), [group], prose=True)
        explained = items.conflicts | items.safe | listed.safe
        conflicts |= listed.conflicts | (text.conflicts - explained)
    return conflicts


def _segments(text: str) -> list[_Phrase]:
    """Normalised words, split at punctuation so "vegan bread, butter" isn't vegan butter.
    Hyphens and apostrophes stay inside a segment."""
    plain = unicodedata.normalize("NFKD", text)  # "crème" -> "creme"
    plain = "".join(ch for ch in plain if not unicodedata.combining(ch))
    parts = re.split(r"[^\w\s'’‐-―-]+", plain)
    return [tokens for part in parts if (tokens := words(part))]


def _matches(tokens: _Phrase, phrases: dict[_Phrase, str]) -> Iterable[tuple[int, int, str]]:
    longest = max(map(len, phrases), default=0)
    for start in range(len(tokens)):
        for end in range(start + 1, min(start + longest, len(tokens)) + 1):
            if (term := phrases.get(tokens[start:end])) is not None:
                yield start, end, term


def _scan_segment(tokens: _Phrase, group: Group, prose: bool) -> Found:
    covered: set[int] = set()
    for start, end, _ in _matches(tokens, group.safe):
        covered.update(range(start, end))
    for start, end, _ in _matches(tokens, group.qualifiers):
        covered.update(range(start, end))
        for i in range(end, min(end + _QUALIFIER_REACH, len(tokens))):
            if tokens[i] in _BREAKS:
                break
            covered.add(i)
    covered.update(i + 1 for i, token in enumerate(tokens) if token in _NEGATIONS)

    conflicts, safe = set(), set()
    for start, end, term in _matches(tokens, group.terms if prose else group.terms | group.dishes):
        (safe if covered.issuperset(range(start, end)) else conflicts).add(term)
    return Found(frozenset(conflicts), frozenset(safe))
