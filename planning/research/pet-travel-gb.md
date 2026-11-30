# Pet travel into Great Britain: verified facts for OpenImmi templates

Checked against GOV.UK on **30 Nov 2026**. OpenImmi uses these facts only to suggest **document categories, date fields and links**. It never computes eligibility or tells the user they can travel. Every template that uses them shows "Check the official guidance" with the source link.

## Sources
- Main guide: https://www.gov.uk/bring-pet-to-great-britain
- Microchip: https://www.gov.uk/bring-pet-to-great-britain/microchip
- Rabies vaccination and boosters: https://www.gov.uk/bring-pet-to-great-britain/rabies-vaccination-and-boosters
- Rabies blood tests: https://www.gov.uk/bring-pet-to-great-britain/rabies-blood-tests
- Tapeworm (dogs): https://www.gov.uk/bring-pet-to-great-britain/tapeworm-treatment-dogs
- Which document: https://www.gov.uk/bring-pet-to-great-britain/which-pet-travel-document
- Pet passport: https://www.gov.uk/bring-pet-to-great-britain/pet-passport
- Animal health certificate (AHC): https://www.gov.uk/bring-pet-to-great-britain/animal-health-certificate-ahc
- GB pet health certificate: https://www.gov.uk/bring-pet-to-great-britain/great-britain-pet-health-certificate
- Ukraine: https://www.gov.uk/guidance/bringing-your-pet-to-the-uk-from-ukraine (**last updated 30 March 2023**. Flag this in the UI as possibly out of date.)
- Pet travel declaration: https://www.gov.uk/government/publications/pet-travel-declaration-for-the-non-commercial-movement-of-animals
- Northern Ireland (separate rules): https://www.daera-ni.gov.uk/articles/travelling-pets

## Verified facts (dogs, cats, ferrets)
| Item | What GOV.UK says |
|---|---|
| Order | Microchip **before or at the same time as** the rabies vaccination. The microchip date must be before the vaccination dates. The chip must meet ISO 11784/11785. |
| Rabies vaccination | The pet must be at least **12 weeks** old. Wait **21 full days** after the first vaccination, or after the last dose of the primary course, before travel. **Regular boosters** are required. A missed booster means restarting the primary course, and also a new blood test for unlisted countries. Validity depends on the vaccine ("ask your vet"). |
| Rabies blood test | Needed when travelling from a non-EU, **unlisted** country. The sample is taken at least **30 days** after vaccination, and must show at least 0.5 IU/ml at an EU-approved lab. Wait **3 months** from the sample date before travel. The test stays valid while boosters are kept up to date. |
| Tapeworm (dogs only) | Given **24 hours to 120 hours (5 days)** before entering GB, and every time the dog enters. It must contain praziquantel or an equivalent. Not needed when coming directly from Finland, Ireland, Northern Ireland, Malta or Norway. |
| Travel documents | An EU pet passport (or one from a listed country). A **GB pet health certificate** (signed by an official vet; the pet must enter GB **within 10 days** of issue). A GB-issued **AHC** (usable for return within **6 months** of entering the EU). A GB pet passport issued **before 1 Jan 2021**. |
| Ukraine | Ukraine is **not in the listed-countries table**. GOV.UK doesn't say "unlisted" outright, so this is our inference. The Ukraine page asks for a microchip, rabies vaccination, a blood test 30 days later, a 3-month wait, a GB pet health certificate and tapeworm treatment for dogs. A pet that doesn't meet these rules needs an **APHA licence** before travel. One licence covers up to 5 own pets. Quarantine can last **up to 4 months**, and home isolation **up to 3 months** (England or Scotland only). More than 5 pets, or rescue animals, count as a commercial import. |
| Other | A pet travel declaration is required for non-commercial moves. Banned dog breeds need a **Certificate of Exemption**. If the rules aren't met, the pet may be quarantined for up to 4 months. |

## Not confirmed
- Whether GB-issued AHCs or passports work for onward EU travel. That is covered on the "taking your pet abroad" pages, which weren't checked.
- Whether a newer Ukraine policy exists after March 2023.
- How long a pet passport stays valid. No period is stated.

## What this means for OpenImmi's `pet` member type
**Categories:** microchip record · rabies vaccination record · rabies blood test result · tapeworm treatment record · pet travel document (EU pet passport, GB pet health certificate or AHC) · pet travel declaration · APHA licence, quarantine or isolation papers · Certificate of Exemption (banned breeds) · other.

**Extra fields:** species, microchip number, microchip date, date of birth.

**Date kinds (entered by the user, never computed as legal deadlines):**
| Kind | Default | Note shown in UI |
|---|---|---|
| `rabies-booster-due` | recurring; the user enters the interval from the vet record; lead 30 days | "A missed booster can mean restarting vaccination and blood tests. Check the official guidance." |
| `health-certificate-issued` | one-off | "GOV.UK: a pet must enter GB within 10 days of issue." |
| `ahc-return-by` | one-off | "GOV.UK: the AHC is valid for return within 6 months of entering the EU." |
| `tapeworm-treatment` | one-off, dogs only | "GOV.UK: 24 to 120 hours before arriving in GB." |
| `blood-test-sample` | one-off | "GOV.UK: travel no earlier than 3 months after the sample date (unlisted countries)." |

Suggestions only: the UI may offer "add a reminder 3 months after this date", but the user confirms it, and the label quotes GOV.UK and doesn't claim it's a deadline.
