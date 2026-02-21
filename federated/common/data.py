from typing import Dict, List, Sequence, Tuple

Example = Tuple[str, str]

CLIENT_DATA: Dict[str, Dict[str, List[Example]]] = {
    "clinic_1": {
        "train": [
            ("chess pains", "chest pains"),
            ("chess pain", "chest pain"),
            ("trophy", "troponin"),
            ("metaformin", "metformin"),
            ("listinopril", "lisinopril"),
            ("short of breath", "shortness of breath"),
        ],
        "val": [
            ("chess pains", "chest pains"),
            ("trophy", "troponin"),
        ],
    },
    "clinic_2": {
        "train": [
            ("chess pains", "chest pains"),
            ("chess pains", "chest pains"),
            ("metaformin", "metformin"),
            ("short of breath", "shortness of breath"),
            ("trophy", "troponin"),
        ],
        "val": [
            ("metaformin", "metformin"),
            ("short of breath", "shortness of breath"),
        ],
    },
    "clinic_3": {
        "train": [
            ("listinopril", "lisinopril"),
            ("trophy", "troponin"),
            ("chess pain", "chest pain"),
            ("short of breath", "shortness of breath"),
            ("chess pains", "chest pains"),
        ],
        "val": [
            ("listinopril", "lisinopril"),
            ("chess pain", "chest pain"),
        ],
    },
}

ALIASES = {
    "1": "clinic_1",
    "2": "clinic_2",
    "3": "clinic_3",
    "clinic_a": "clinic_1",
    "clinic_b": "clinic_2",
    "clinic_c": "clinic_3",
}


def get_client_dataset(client_id: str) -> Dict[str, Sequence[Example]]:
    key = ALIASES.get(client_id, client_id)
    if key not in CLIENT_DATA:
        raise ValueError(f"Unknown client_id '{client_id}'. Use one of: {sorted(CLIENT_DATA.keys())}")
    return CLIENT_DATA[key]
