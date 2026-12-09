"""Frozen Phase 08 concept-fault allowlist. Semantic category is not verified asset jurisdiction."""
from dataclasses import dataclass
from types import MappingProxyType
from .contracts import Department, Ownership

FAULTS = MappingProxyType(dict(zip((f"F{i:02}" for i in range(1,25)), (
    "unavailable", "reduced_performance", "intermittent", "physical_damage",
    "leakage", "obstruction", "overflow", "contamination", "missing_asset",
    "incorrect_billing", "measurement_error", "service_omission",
    "unauthorized_activity", "safety_hazard", "accumulation", "structural_instability",
    "malfunction", "disconnection", "unrestored_infrastructure", "excessive_output",
    "service_delay", "documentation_discrepancy", "public_nuisance", "improper_operation"
))))

@dataclass(frozen=True)
class Concept:
    id: str
    department: Department
    name: str
    aliases: tuple[str, ...]
    faults: frozenset[str]
    ownership: Ownership
    jurisdiction_conditional: bool

# Phase 03 allowlist plus explicit Phase 05/08 amendments.
# Bare ambiguous terms are intentionally retained as competing candidates.
_ROWS = (
("E01","electricity supply","bijli|light|current|electricity|electric supply", "1 2 3 18 20"),
("E02","transformer","transformer|pmt|transfarmer", "4 5 14 17 20"),
("E03","distribution network","taar|khamba|feeder|bijli ki taar|electric wire", "1 3 4 6 9 14 17"),
("E04","electricity meter","bijli meter|bijli ka meter|electric meter|meter", "3 4 9 11 13 14 17"),
("E05","voltage","voltage|current kam|phase", "2 3 20"),
("E06","electricity billing","bijli ka bill|bijli bill|electric bill|bill|units", "10 11 22"),
("E07","service connection","bijli connection|electric connection|connection|service line", "4 12 13 17 18 21"),
("E08","network safety and theft","kunda|nangi taar|bijli chori", "13 14 24"),
("M01","road surface","sarak|sadak|road|gali", "4 6 14 16 19"),
("M02","public lighting","streetlight|street light|gali ki light|gali ki batti|public lamp|light", "2 3 4 9 14 17 21"),
("M03","pedestrian pathway","footpath|foot path|paidal rasta|walkway", "4 6 9 14 19"),
("M04","bridge and flyover","pul|bridge|flyover", "4 6 9 14 16 19"),
("M05","underpass","underpass|neeche ka rasta", "4 6 7 14 19"),
("M06","stormwater drainage","barsati nala|rain drain|storm drain|nala", "4 6 7 14 15"),
("M07","road reinstatement","road cutting|khudi sarak|khudi hui road", "4 12 14 19 21"),
("M08","roadside assets","divider|railing|median", "4 9 14 17"),
("M09","traffic infrastructure","traffic signal|traffic light|road sign|signal", "3 4 9 14 17 24"),
("W01","water supply","pani|paani|nal|nalka|water supply", "1 2 3 8 18"),
("W02","water pipeline","pani ki line|pani ki pipe|water pipeline|pipe|line|pipeline", "4 5 6 13 14"),
("W03","sewer network","gutter|gatar|sewer|sewage|sewerage|nala", "4 5 6 7 8 14"),
("W04","water pressure","pani ka pressure|water pressure|dhar|pressure", "2 3 20"),
("W05","water quality","ganda pani|badbudar pani|pani ki quality", "8 14"),
("W06","utility pumping assets","pumping station|sarkari pump|public pump|motor", "3 4 5 14 17"),
("W07","sewer access","manhole|gutter ka dhakkan|sewer cover", "4 6 7 9 14"),
("W08","consumer water services","pani ka bill|pani ka meter|water meter|meter|bill|connection", "5 10 11 12 13 17 18 21 22"),
("W09","hydrants and tankers","hydrant|pani ka tanker|utility tanker", "1 2 5 10 12 13 17 21 24"),
("G01","gas supply","gas|ges|sui gas|natural gas|piped gas", "1 2 3 18"),
("G02","gas pipeline","gas ki line|gas ki pipe|gas pipeline|pipe|line|pipeline", "4 5 6 13 14"),
("G03","gas meter","gas meter|gas ka meter|meter", "3 4 5 9 11 13 14 17"),
("G04","gas pressure","gas ka pressure|halki gas|pressure", "2 3 20"),
("G05","utility regulator","gas regulator|utility regulator|regulator", "3 4 5 14 17 20"),
("G06","gas billing","gas ka bill|gas bill|gas charges|bill|units", "10 11 22"),
("G07","gas connection","gas connection|service valve|connection|service line", "4 5 12 13 18 21"),
("G08","distribution safety and theft","gas chori|illegal gas connection", "5 13 14 24"),
("G09","gas quality","gas ki quality|gandi gas", "8 14"),
("S01","municipal garbage","kachra|koora|kuda|solid waste", "8 14 15 23"),
("S02","collection service","kachray ki gari|kachra uthane wali gari|garbage collection|safai wala", "12 21 24"),
("S03","waste container","dustbin|dust bin|kachray ka daba|waste container", "4 6 7 9 14"),
("S04","public sweeping","jharoo|safai|street sweeping", "12 15 21 24"),
("S05","unauthorized dumping","kachra phenkna|dump|illegal dumping", "13 14 15 23"),
("S06","waste transportation","garbage truck|kachra truck|kachray ki gari", "4 12 21 23 24"),
("S07","waste nuisance","kachray ki badbu|makhiyan|badbu", "14 15 23"),
("S08","municipal disposal","dumping ground|waste point", "7 13 14 15 23 24"),
("S09","improper waste handling","kachra jalana|kachra bikherna", "13 14 23 24"),
("B01","building structure","imarat|building|deewar|structural wall", "4 14 16"),
("B02","building construction","tameer|construction", "13 14 16"),
("B03","foundation and supports","buniyad|pillar|sutoon|foundation", "4 14 16"),
("B04","roof and slab","chhat|slab|lintel", "4 14 16"),
("B05","approved building plan","naqsha|approved plan|noc", "13 21 22"),
("B06","additional construction","extra manzil|extra floor", "13 14 16"),
("B07","structural alteration","deewar torna|pillar hatana|load bearing support", "13 14 16"),
("B08","builder compliance","builder|developer|project", "13 14 22 24"),
("B09","occupancy compliance","completion certificate|qabza certificate|occupancy certificate", "13 21 22"),
("B10","public-sale development","builder ki scheme|flat project|public sale plan", "13 14 21 22 24"),
)
_PREFIX = dict(zip("EMWGSB",(Department.KELECTRIC,Department.KMC,Department.KWSC,Department.SSGC,Department.SSWMB,Department.SBCA)))

def _concept(row):
    i,name,aliases,faults = row
    d = _PREFIX[i[0]]
    own = (Ownership.MUNICIPAL if i[0] in "MS" else
           Ownership.UNKNOWN if i[0] == "B" else Ownership.UTILITY)
    return Concept(i,d,name,tuple(aliases.split("|")),
                   frozenset(f"F{int(n):02}" for n in faults.split()),own,i[0] in "MS")
CONCEPTS = MappingProxyType({r[0]:_concept(r) for r in _ROWS})
def compatible(concept_id: str, fault_id: str) -> bool:
    c = CONCEPTS.get(concept_id)
    return c is not None and fault_id in c.faults
def lexical_candidates(alias: str) -> tuple[Concept, ...]:
    """Retrieval only, not routing; exact phrase after lexical processing."""
    key = " ".join(alias.casefold().split())
    return tuple(c for c in CONCEPTS.values() if key in c.aliases)
def candidate_department(concept_id: str, fault_id: str, ownership: Ownership) -> Department | None:
    """Semantic category only. Unknown/private equipment is not established utility responsibility.
    Private building regulation may still be in scope. Caller must resolve evidence and jurisdiction.
    """
    c = CONCEPTS.get(concept_id)
    if c is None or not compatible(concept_id,fault_id):
        return None
    if c.department is not Department.SBCA and ownership is not c.ownership:
        return None
    return c.department
