from pathlib import Path

from common.model import apply_corrections_to_text, load_model_artifact

ARTIFACT_DIR = Path(__file__).resolve().parent / "artifacts"


def main() -> None:
    weights = load_model_artifact(ARTIFACT_DIR)
    sample = (
        "Patient reports chess pains and short of breath. "
        "Please check trophy and continue metaformin with listinopril."
    )
    corrected = apply_corrections_to_text(sample, weights)

    print("Original:")
    print(sample)
    print("\nCorrected:")
    print(corrected)


if __name__ == "__main__":
    main()
