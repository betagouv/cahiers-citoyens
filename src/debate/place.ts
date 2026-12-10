export interface Place {
  postalCode: string | null;
  departmentCode: string | null;
}

const NO_PLACE: Place = { postalCode: null, departmentCode: null };

// Département d'un code postal : 2A et 2B se partagent les codes en 20, l'outre-mer
// prend trois chiffres.
function departmentOfPostalCode(postalCode: string): string {
  if (postalCode.startsWith("20")) {
    return Number(postalCode) < 20200 ? "2A" : "2B";
  }
  if (postalCode.startsWith("97") || postalCode.startsWith("98")) {
    return postalCode.slice(0, 3);
  }
  return postalCode.slice(0, 2);
}

// Code postal saisi sur la plateforme. Quatre chiffres : le zéro de tête perdu
// (« 1000 » pour 01000). Deux chiffres : un numéro de département, sans code
// postal. Un département absent de `departments` (Monaco, 980) reste vide.
export function placeFromZipCode(
  raw: string,
  departments: ReadonlySet<string>,
): Place {
  const digits = raw.trim();
  if (!/^\d+$/.test(digits)) return NO_PLACE;
  if (digits.length === 2) {
    return {
      postalCode: null,
      departmentCode: departments.has(digits) ? digits : null,
    };
  }
  if (digits.length !== 4 && digits.length !== 5) return NO_PLACE;
  const postalCode = digits.padStart(5, "0");
  const departmentCode = departmentOfPostalCode(postalCode);
  return {
    postalCode,
    departmentCode: departments.has(departmentCode) ? departmentCode : null,
  };
}

// Code département d'un compte rendu : « 1 » pour 01, « Non renseigné ».
export function departmentFromCode(
  raw: string,
  departments: ReadonlySet<string>,
): string | null {
  const code = /^\d$/.test(raw) ? `0${raw}` : raw;
  return departments.has(code) ? code : null;
}
