from __future__ import annotations

import json
from datetime import date, datetime, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from .. import schemas as s
from ..database import get_db
from ..deps import ADMIN_ROLES, get_current_user, require_roles
from ..services import get_or_404

router = APIRouter(prefix="/papers", tags=["papers"])
FACULTY_AND_ADMIN = (*ADMIN_ROLES, m.Role.faculty.value)

# ---- Curated CBSE Questions Bank ----------------------------------------
CURATED_CBSE_QUESTIONS = [
    # Class 12 - Physics
    {
        "class_level": "12",
        "subject": "Physics",
        "chapter_number": 1,
        "chapter_title": "Electric Charges and Fields",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "medium",
        "question_text": "An electric dipole of dipole moment p is placed in a uniform electric field E. The torque experienced by the dipole is maximum when the angle between p and E is:",
        "options": ["0°", "45°", "90°", "180°"],
        "correct_answer": "C",
        "solution_text": "Torque τ = p × E = pE sin θ. Torque is maximum when sin θ = 1, i.e., θ = 90°.",
        "step_marking_scheme": "1 mark for correct formula substitution and angle identification.",
    },
    {
        "class_level": "12",
        "subject": "Physics",
        "chapter_number": 1,
        "chapter_title": "Electric Charges and Fields",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "medium",
        "question_text": "The electric flux through a closed Gaussian surface enclosing an electric dipole of dipole moment 2q·a is:",
        "options": ["q / ε₀", "2q / ε₀", "Zero", "2p / ε₀"],
        "correct_answer": "C",
        "solution_text": "By Gauss's Law, total electric flux Φ = q_enclosed / ε₀. A dipole consists of equal and opposite charges (+q and -q), so q_net = 0, hence flux = 0.",
        "step_marking_scheme": "1 mark for net enclosed charge calculation.",
    },
    {
        "class_level": "12",
        "subject": "Physics",
        "chapter_number": 1,
        "chapter_title": "Electric Charges and Fields",
        "question_type": "assertion_reason",
        "marks": 1,
        "difficulty": "hard",
        "question_text": "Assertion (A): Electrostatic field lines do not form closed loops.\nReason (R): Electrostatic field is conservative in nature and work done along a closed path is zero.",
        "options": [
            "Both A and R are true and R is the correct explanation of A",
            "Both A and R are true but R is NOT the correct explanation of A",
            "A is true but R is false",
            "A is false but R is true",
        ],
        "correct_answer": "A",
        "solution_text": "Electrostatic field lines originate from positive charges and terminate on negative charges; they do not form closed continuous loops because the line integral of electrostatic field ∮E·dl = 0 for conservative fields.",
        "step_marking_scheme": "1 mark for asserting conservative nature of electric field.",
    },
    {
        "class_level": "12",
        "subject": "Physics",
        "chapter_number": 1,
        "chapter_title": "Electric Charges and Fields",
        "question_type": "vsa",
        "marks": 2,
        "difficulty": "easy",
        "question_text": "Define electric dipole moment. Write its SI unit and state whether it is a scalar or vector quantity.",
        "options": None,
        "correct_answer": "p = q · 2a, Unit: Coulomb-meter (C·m), Vector directed from -q to +q",
        "solution_text": "Electric dipole moment is defined as the product of the magnitude of either charge and the distance between them: p = q × (2a). It is a vector quantity pointing from negative to positive charge. SI unit: Coulomb-meter (C·m).",
        "step_marking_scheme": "1 mark for definition and formula, 0.5 mark for SI unit, 0.5 mark for vector direction.",
    },
    {
        "class_level": "12",
        "subject": "Physics",
        "chapter_number": 1,
        "chapter_title": "Electric Charges and Fields",
        "question_type": "sa",
        "marks": 3,
        "difficulty": "medium",
        "question_text": "State Gauss's Law in electrostatics. Use it to derive an expression for the electric field intensity due to an infinitely long straight uniformly charged wire of linear charge density λ.",
        "options": None,
        "correct_answer": "E = λ / (2πε₀r)",
        "solution_text": "Gauss's law states that total electric flux through a closed surface is 1/ε₀ times net enclosed charge: ∮E·dA = q_enc/ε₀. For a cylindrical Gaussian surface of radius r and length L coaxial with wire: ∮E·dA = E(2πrL). Enclosed charge q = λL. Therefore E(2πrL) = λL / ε₀ => E = λ / (2πε₀r).",
        "step_marking_scheme": "1 mark for Gauss Law statement, 1 mark for neat Gaussian cylinder diagram, 1 mark for step-by-step derivation of E = λ/(2πε₀r).",
    },
    {
        "class_level": "12",
        "subject": "Physics",
        "chapter_number": 1,
        "chapter_title": "Electric Charges and Fields",
        "question_type": "la",
        "marks": 5,
        "difficulty": "hard",
        "question_text": "(a) Derive an expression for the electric field at a point on the equatorial line of an electric dipole of dipole moment p.\n(b) Two point charges +4 μC and -4 μC are placed 20 cm apart in vacuum. Calculate the electric field at the midpoint of the line joining them.",
        "options": None,
        "correct_answer": "(a) E_eq = p / (4πε₀(r² + a²)^(3/2)), (b) E = 7.2 × 10⁶ N/C towards negative charge",
        "solution_text": "(a) Equatorial field: Resolving E+ and E- into parallel and perpendicular components, vertical components cancel. E_eq = 2 E+ cos θ = 2 [q / 4πε₀(r²+a²)] [a / √(r²+a²)] = p / [4πε₀(r²+a²)^(3/2)]. For r >> a, E_eq = p / (4πε₀r³).\n(b) Midpoint r = 0.1 m. E₁ = (9×10⁹ × 4×10⁻⁶)/(0.1)² = 3.6 × 10⁶ N/C towards -4 μC. E₂ = 3.6 × 10⁶ N/C towards -4 μC. Total E = E₁ + E₂ = 7.2 × 10⁶ N/C directed towards -4 μC charge.",
        "step_marking_scheme": "3 marks for derivation with labeled diagram, 2 marks for numerical calculation with SI units.",
    },
    {
        "class_level": "12",
        "subject": "Physics",
        "chapter_number": 1,
        "chapter_title": "Electric Charges and Fields",
        "question_type": "case_study",
        "marks": 4,
        "difficulty": "medium",
        "question_text": "Case Study: Electrostatic Shielding\nA Faraday cage is an enclosure used to block electric fields. When an external electric field is applied, the charges in the conductor redistribute such that the interior field cancels out.\n(i) What is the value of electric field inside a hollow charged conductor? (1 mark)\n(ii) Why is it safer to remain inside a car during a lightning thunderstorm? (1 mark)\n(iii) A spherical metal shell of radius R has charge Q. Find the electric potential at any point r < R inside the shell. (2 marks)",
        "options": None,
        "correct_answer": "(i) E = 0, (ii) Metal body behaves as Faraday cage, (iii) V = Q / (4πε₀R) constant throughout interior",
        "solution_text": "(i) Electric field inside a conductor in electrostatic equilibrium is zero.\n(ii) The metallic body of car acts as a Faraday cage, channeling lightning charges to the ground through tires/wet surface without entering the car cabin.\n(iii) Since E = -dV/dr = 0 inside, potential V is constant and equals the surface potential V = Q / (4πε₀R).",
        "step_marking_scheme": "1 mark for part (i), 1 mark for part (ii), 2 marks for part (iii) derivation.",
    },

    # Class 10 - Mathematics
    {
        "class_level": "10",
        "subject": "Mathematics",
        "chapter_number": 1,
        "chapter_title": "Real Numbers & Polynomials",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "easy",
        "question_text": "If the HCF of 65 and 117 is expressible in the form 65m - 117, then the value of m is:",
        "options": ["4", "2", "1", "3"],
        "correct_answer": "B",
        "solution_text": "65 = 13 × 5 and 117 = 13 × 3 × 3. HCF(65, 117) = 13. Given 65m - 117 = 13 => 65m = 130 => m = 2.",
        "step_marking_scheme": "1 mark for calculating HCF and solving linear equation.",
    },
    {
        "class_level": "10",
        "subject": "Mathematics",
        "chapter_number": 1,
        "chapter_title": "Real Numbers & Polynomials",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "medium",
        "question_text": "If α and β are the zeroes of the quadratic polynomial f(x) = x² - 5x + k such that α - β = 1, then the value of k is:",
        "options": ["4", "5", "6", "10"],
        "correct_answer": "C",
        "solution_text": "α + β = 5, αβ = k. (α - β)² = (α + β)² - 4αβ => 1² = 5² - 4k => 1 = 25 - 4k => 4k = 24 => k = 6.",
        "step_marking_scheme": "1 mark for algebraic identity expansion.",
    },
    {
        "class_level": "10",
        "subject": "Mathematics",
        "chapter_number": 1,
        "chapter_title": "Real Numbers & Polynomials",
        "question_type": "vsa",
        "marks": 2,
        "difficulty": "medium",
        "question_text": "Prove that 3 + 2√5 is an irrational number, given that √5 is irrational.",
        "options": None,
        "correct_answer": "Contradiction proof showing rational = irrational",
        "solution_text": "Assume on the contrary that 3 + 2√5 is rational. Let 3 + 2√5 = a/b where a, b are coprime integers (b ≠ 0). 2√5 = (a/b) - 3 = (a - 3b)/b => √5 = (a - 3b)/(2b). Since a, b are integers, (a - 3b)/(2b) is rational, implying √5 is rational. This contradicts the given fact that √5 is irrational. Hence, 3 + 2√5 is irrational.",
        "step_marking_scheme": "1 mark for assumption and algebraic rearranging, 1 mark for contradiction argument.",
    },
    {
        "class_level": "10",
        "subject": "Mathematics",
        "chapter_number": 1,
        "chapter_title": "Real Numbers & Polynomials",
        "question_type": "sa",
        "marks": 3,
        "difficulty": "medium",
        "question_text": "Find the zeroes of the quadratic polynomial 6x² - 3 - 7x and verify the relationship between the zeroes and the coefficients.",
        "options": None,
        "correct_answer": "Zeroes: 3/2 and -1/3. Sum = 7/6 = -b/a. Product = -3/6 = c/a.",
        "solution_text": "Rewrite as 6x² - 7x - 3 = 0. Factorize: 6x² - 9x + 2x - 3 = 3x(2x - 3) + 1(2x - 3) = (2x - 3)(3x + 1) = 0. Zeroes are α = 3/2, β = -1/3. Verification: Sum = α + β = 3/2 - 1/3 = 7/6; -b/a = -(-7)/6 = 7/6. Product = αβ = (3/2)(-1/3) = -1/2; c/a = -3/6 = -1/2. Verified.",
        "step_marking_scheme": "1.5 marks for factorization & zeroes, 1.5 marks for sum and product coefficient verification.",
    },
    {
        "class_level": "10",
        "subject": "Mathematics",
        "chapter_number": 1,
        "chapter_title": "Real Numbers & Polynomials",
        "question_type": "la",
        "marks": 5,
        "difficulty": "hard",
        "question_text": "(a) State the Fundamental Theorem of Arithmetic.\n(b) An army contingent of 616 members is to march behind an army band of 32 members in a parade. Find the maximum number of columns in which they can march.\n(c) Check whether 6^n can end with the digit 0 for any natural number n.",
        "options": None,
        "correct_answer": "(a) Theorem statement, (b) Maximum columns = HCF(616, 32) = 8, (c) Cannot end in 0 as prime factors are 2 and 3 only (lacks 5)",
        "solution_text": "(a) Every composite number can be uniquely factored as a product of primes, up to order.\n(b) Max columns = HCF(616, 32). 616 = 32 × 19 + 8; 32 = 8 × 4 + 0. HCF = 8 columns.\n(c) For a number to end in 0, its prime factorization must contain both 2 and 5. Prime factors of 6^n = (2 × 3)^n = 2^n × 3^n. By uniqueness of FTA, 5 is not a factor of 6^n. Thus, 6^n cannot end with 0.",
        "step_marking_scheme": "1 mark for theorem, 2 marks for Euclid HCF calculation, 2 marks for 6^n prime factorization proof.",
    },

    # Class 12 - Chemistry
    {
        "class_level": "12",
        "subject": "Chemistry",
        "chapter_number": 1,
        "chapter_title": "Solutions & Electrochemistry",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "medium",
        "question_text": "An aqueous solution of 0.1 M glucose, 0.1 M BaCl₂, and 0.1 M NaCl are prepared. The order of their boiling points is:",
        "options": [
            "Glucose < NaCl < BaCl₂",
            "BaCl₂ < NaCl < Glucose",
            "NaCl < BaCl₂ < Glucose",
            "Glucose < BaCl₂ < NaCl",
        ],
        "correct_answer": "A",
        "solution_text": "Elevation in boiling point ΔTb = i·Kb·m. Glucose (i=1), NaCl (i=2), BaCl₂ (i=3). Since BaCl₂ has the highest van 't Hoff factor, its boiling point is the highest.",
        "step_marking_scheme": "1 mark for van 't Hoff factor comparison.",
    },
    {
        "class_level": "12",
        "subject": "Chemistry",
        "chapter_number": 1,
        "chapter_title": "Solutions & Electrochemistry",
        "question_type": "vsa",
        "marks": 2,
        "difficulty": "medium",
        "question_text": "State Henry's Law and mention one important application in deep-sea diving.",
        "options": None,
        "correct_answer": "p = K_H · x. Scuba divers use air diluted with helium to avoid the bends.",
        "solution_text": "Henry's Law states that at constant temperature, the solubility of a gas in a liquid is directly proportional to partial pressure of the gas above the solution: p = K_H · x. Application: Scuba divers breathe air diluted with helium (11.7% He, 56.2% N₂, 32.1% O₂) to avoid painful nitrogen gas bubbles ('the bends') in blood capillaries upon ascending.",
        "step_marking_scheme": "1 mark for law statement and equation, 1 mark for deep-sea diving helium dilution explanation.",
    },
    {
        "class_level": "12",
        "subject": "Chemistry",
        "chapter_number": 1,
        "chapter_title": "Solutions & Electrochemistry",
        "question_type": "sa",
        "marks": 3,
        "difficulty": "medium",
        "question_text": "Calculate the freezing point of an aqueous solution containing 10.5 g of magnesium bromide (MgBr₂) in 200 g of water, assuming complete dissociation. (Molar mass of MgBr₂ = 184 g/mol, Kf for water = 1.86 K·kg/mol).",
        "options": None,
        "correct_answer": "Tf = -1.59 °C (271.56 K)",
        "solution_text": "MgBr₂ -> Mg²⁺ + 2Br⁻, so i = 3. Moles = 10.5 / 184 = 0.0571 mol. Molality m = 0.0571 / 0.2 kg = 0.2855 mol/kg. ΔTf = i · Kf · m = 3 × 1.86 × 0.2855 = 1.593 K. Freezing point = 0 - 1.59 = -1.59 °C.",
        "step_marking_scheme": "1 mark for moles & molality, 1 mark for van 't Hoff factor i=3, 1 mark for final freezing point.",
    },
    {
        "class_level": "12",
        "subject": "Chemistry",
        "chapter_number": 1,
        "chapter_title": "Solutions & Electrochemistry",
        "question_type": "la",
        "marks": 5,
        "difficulty": "hard",
        "question_text": "(a) State Kohlrausch's law of independent migration of ions.\n(b) The molar conductivity of 0.025 mol/L methanoic acid is 46.1 S cm² mol⁻¹. Calculate its degree of dissociation (α) and dissociation constant (Ka). Given: λ°(H⁺) = 349.6 S cm² mol⁻¹ and λ°(HCOO⁻) = 54.6 S cm² mol⁻¹.",
        "options": None,
        "correct_answer": "(a) Law statement, (b) Λ°m = 404.2, α = 0.114, Ka = 3.67 × 10⁻⁴ mol/L",
        "solution_text": "(a) Kohlrausch's law: Limiting molar conductivity of an electrolyte is the sum of limiting ionic conductivities of its individual cations and anions.\n(b) Λ°m(HCOOH) = λ°(H⁺) + λ°(HCOO⁻) = 349.6 + 54.6 = 404.2 S cm² mol⁻¹. Degree of dissociation α = Λm / Λ°m = 46.1 / 404.2 = 0.114. Dissociation constant Ka = cα² / (1 - α) = 0.025 × (0.114)² / (1 - 0.114) = 0.025 × 0.0130 / 0.886 = 3.67 × 10⁻⁴ mol/L.",
        "step_marking_scheme": "1.5 marks for Kohlrausch statement, 1.5 marks for limiting conductivity & alpha, 2 marks for Ka calculation.",
    },

    # Class 9 - Science
    {
        "class_level": "9",
        "subject": "Science",
        "chapter_number": 8,
        "chapter_title": "Motion",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "easy",
        "question_text": "The numerical ratio of displacement to distance for a moving object is:",
        "options": ["Always less than 1", "Always equal to 1", "Always more than 1", "Equal to or less than 1"],
        "correct_answer": "D",
        "solution_text": "Displacement is the shortest distance between initial and final positions. Displacement ≤ distance, so ratio is always ≤ 1.",
        "step_marking_scheme": "1 mark for correct conceptual property identification.",
    },
    {
        "class_level": "9",
        "subject": "Science",
        "chapter_number": 9,
        "chapter_title": "Force and Laws of Motion",
        "question_type": "sa",
        "marks": 3,
        "difficulty": "medium",
        "question_text": "State Newton's second law of motion. Deduce the mathematical formula F = ma from it.",
        "options": None,
        "correct_answer": "F ∝ dp/dt => F = k·m(v - u)/t = ma (k=1)",
        "solution_text": "Newton's second law states that the rate of change of momentum of an object is directly proportional to the applied unbalanced force in the direction of force. Let initial momentum p1 = mu, final momentum p2 = mv. Rate of change = (mv - mu)/t = m(v - u)/t = ma. Therefore F ∝ ma => F = k·ma. In SI units, k = 1, so F = ma.",
        "step_marking_scheme": "1 mark for statement, 1.5 marks for algebraic deduction, 0.5 mark for defining SI unit of force (Newton).",
    },

    # Class 11 - Physics
    {
        "class_level": "11",
        "subject": "Physics",
        "chapter_number": 2,
        "chapter_title": "Units and Measurements",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "medium",
        "question_text": "The dimensions of Planck's constant (h) are the same as that of:",
        "options": ["Linear momentum", "Angular momentum", "Work", "Energy"],
        "correct_answer": "B",
        "solution_text": "E = hν => [h] = [E]/[ν] = [ML²T⁻²]/[T⁻¹] = [ML²T⁻¹]. Angular momentum L = mvr => [L] = [M][LT⁻¹][L] = [ML²T⁻¹]. Both have identical dimensions.",
        "step_marking_scheme": "1 mark for dimensional equation matching.",
    },
    {
        "class_level": "11",
        "subject": "Physics",
        "chapter_number": 4,
        "chapter_title": "Motion in a Plane (Vectors & Projectile)",
        "question_type": "la",
        "marks": 5,
        "difficulty": "hard",
        "question_text": "A projectile is fired with an initial velocity u at an angle θ with the horizontal. Derive expressions for:\n(a) Time of flight (T)\n(b) Maximum height reached (H)\n(c) Horizontal range (R) and prove that maximum range occurs at θ = 45°.",
        "options": None,
        "correct_answer": "T = 2u sin θ / g, H = u² sin² θ / (2g), R = u² sin 2θ / g, R_max at θ = 45°",
        "solution_text": "(a) Vertical motion: v_y = u sin θ - gt. At top, v_y = 0 => t = u sin θ / g. Total time T = 2t = 2u sin θ / g.\n(b) Using v² - u² = 2as: 0 - (u sin θ)² = -2gH => H = u² sin² θ / (2g).\n(c) Horizontal motion: R = (u cos θ) · T = u cos θ · (2u sin θ / g) = u²(2 sin θ cos θ)/g = u² sin 2θ / g. R is maximum when sin 2θ = 1 => 2θ = 90° => θ = 45°.",
        "step_marking_scheme": "1.5 marks for Time of flight, 1.5 marks for Maximum height, 2 marks for Range and θ=45° condition.",
    },

    # Case-Based Integrated Study (Section D / E: 4 Marks)
    {
        "class_level": "12",
        "subject": "Physics",
        "chapter_number": 3,
        "chapter_title": "Current Electricity & Potentiometer",
        "question_type": "case_study",
        "marks": 4,
        "difficulty": "hard",
        "question_text": "Case Study: Wheatstone Bridge Principle in Precision Measurements\nA Wheatstone bridge arrangement consists of four resistances P, Q, R, and S arranged in a quadrilateral. A galvanometer G is connected between B and D, and a cell E between A and C.\n(a) State the condition under which the Wheatstone bridge is balanced. (1 Mark)\n(b) Why is null deflection method preferred over deflection methods for resistance measurement? (1 Mark)\n(c) In a balanced Wheatstone bridge, P = 10 Ω, Q = 20 Ω, R = 15 Ω. Calculate the value of unknown resistance S. If the galvanometer and cell are interchanged, does the balance condition alter? (2 Marks)",
        "options": None,
        "correct_answer": "(a) P/Q = R/S, (b) Zero current drawn from circuit, (c) S = 30 Ω; Balance condition remains unaltered.",
        "solution_text": "(a) Balanced when potential at B equals potential at D (V_B = V_D), so no current flows through galvanometer (I_g = 0): P / Q = R / S.\n(b) Null deflection draws zero current at balance point, eliminating internal resistance errors of the measuring device.\n(c) P / Q = R / S => 10 / 20 = 15 / S => S = 15 × 2 = 30 Ω. Interchanging cell and galvanometer does not change the balance condition (conjugate arms property).",
        "step_marking_scheme": "1 mark for balance ratio, 1 mark for null deflection reason, 2 marks for S=30Ω and conjugate arms justification.",
    },

    # Class 12 - Accountancy
    {
        "class_level": "12",
        "subject": "Accountancy",
        "chapter_number": 1,
        "chapter_title": "Accounting for Partnership: Fundamentals",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "easy",
        "question_text": "In the absence of a partnership deed, the rate of interest on a partner's loan to the firm is:",
        "options": ["6% p.a. simple interest", "12% p.a.", "No interest payable", "Equal to bank rate"],
        "correct_answer": "A",
        "solution_text": "As per Section 13(d) of the Indian Partnership Act, 1932, in the absence of an agreement, partners are entitled to interest on loans/advances at 6% p.a.",
        "step_marking_scheme": "1 mark for citing 6% p.a.",
    },
    {
        "class_level": "12",
        "subject": "Accountancy",
        "chapter_number": 1,
        "chapter_title": "Accounting for Partnership: Fundamentals",
        "question_type": "sa",
        "marks": 3,
        "difficulty": "medium",
        "question_text": "A and B are partners sharing profits in the ratio 3:2 with capitals of ₹5,00,000 and ₹3,00,000. Interest on capital is agreed at 6% p.a. B is entitled to an annual salary of ₹60,000. Net profit for the year before any appropriations is ₹1,80,000. Prepare the Profit and Loss Appropriation Account.",
        "options": None,
        "correct_answer": "Divisible Profit = ₹72,000 (A: ₹43,200, B: ₹28,800)",
        "solution_text": "P&L Appropriation A/c: Credit Net Profit ₹1,80,000. Debit Interest on Capital: A = 6% of 5,00,000 = ₹30,000; B = 6% of 3,00,000 = ₹18,000 (Total IOC = ₹48,000). Debit B's Salary: ₹60,000. Divisible Profit = 1,80,000 - (48,000 + 60,000) = ₹72,000. Distributed in 3:2 -> A: 72,000 × 3/5 = ₹43,200; B: 72,000 × 2/5 = ₹28,800.",
        "step_marking_scheme": "1 mark for IOC calculation, 0.5 mark for salary, 1.5 marks for divisible profit distribution.",
    },

    # Class 12 - Biology
    {
        "class_level": "12",
        "subject": "Biology",
        "chapter_number": 2,
        "chapter_title": "Sexual Reproduction in Flowering Plants",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "easy",
        "question_text": "In a typical angiosperm embryo sac, the egg apparatus consists of:",
        "options": [
            "One egg cell and two synergids",
            "Two egg cells and one synergid",
            "Three antipodal cells and two synergids",
            "One egg cell and one central cell",
        ],
        "correct_answer": "A",
        "solution_text": "The egg apparatus located at the micropylar end consists of two synergids with filiform apparatus and one egg cell.",
        "step_marking_scheme": "1 mark for identifying one egg cell and two synergids.",
    },
    {
        "class_level": "12",
        "subject": "Biology",
        "chapter_number": 2,
        "chapter_title": "Sexual Reproduction in Flowering Plants",
        "question_type": "sa",
        "marks": 3,
        "difficulty": "medium",
        "question_text": "Explain the phenomenon of double fertilization in angiosperms. Why is it considered unique to flowering plants?",
        "options": None,
        "correct_answer": "Syngamy (egg + male gamete -> zygote) and Triple Fusion (central cell + second male gamete -> PEN 3n)",
        "solution_text": "Double fertilization involves two fusion events: (1) Syngamy where one male gamete fuses with egg cell nucleus to form diploid zygote (2n), and (2) Triple fusion where second male gamete fuses with two polar nuclei to form triploid Primary Endosperm Nucleus (PEN, 3n). It is unique because it ensures endosperm nourishment only after fertilization.",
        "step_marking_scheme": "1.5 marks for syngamy explanation, 1.5 marks for triple fusion and significance.",
    },

    # Class 12 - Business Studies
    {
        "class_level": "12",
        "subject": "Business Studies",
        "chapter_number": 2,
        "chapter_title": "Principles of Management",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "easy",
        "question_text": "Which principle of Henri Fayol prevents dual subordination and conflicting orders in an enterprise?",
        "options": ["Unity of Direction", "Unity of Command", "Scalar Chain", "Division of Work"],
        "correct_answer": "B",
        "solution_text": "Principle of Unity of Command states that an employee should receive orders from and be accountable to one and only one superior.",
        "step_marking_scheme": "1 mark for Unity of Command.",
    },
    {
        "class_level": "12",
        "subject": "Business Studies",
        "chapter_number": 2,
        "chapter_title": "Principles of Management",
        "question_type": "sa",
        "marks": 3,
        "difficulty": "medium",
        "question_text": "Differentiate between Henri Fayol's Unity of Command and Unity of Direction on any three grounds.",
        "options": None,
        "correct_answer": "Meaning, Aim, and Implications difference",
        "solution_text": "(1) Meaning: Unity of command requires one subordinate to receive orders from one boss; Unity of direction requires one head and one plan for a group of activities having the same objective. (2) Aim: Unity of command prevents dual subordination; Unity of direction prevents overlapping of activities. (3) Implications: Unity of command affects an individual employee; Unity of direction affects the entire organization.",
        "step_marking_scheme": "1 mark for each valid point of distinction with basis.",
    },

    # Class 12 - Economics
    {
        "class_level": "12",
        "subject": "Economics",
        "chapter_number": 3,
        "chapter_title": "Money and Banking",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "easy",
        "question_text": "If the Legal Reserve Ratio (LRR) is 20%, the value of money multiplier will be:",
        "options": ["2", "5", "10", "20"],
        "correct_answer": "B",
        "solution_text": "Money multiplier k = 1 / LRR = 1 / 0.20 = 5 times.",
        "step_marking_scheme": "1 mark for formula and correct multiplier value 5.",
    },

    # Class 12 - Information Practices
    {
        "class_level": "12",
        "subject": "Information Practices",
        "chapter_number": 1,
        "chapter_title": "Data Handling using Pandas and Data Visualization",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "medium",
        "question_text": "In Python Pandas, which method is used to sort DataFrame records by a specific column?",
        "options": ["df.sort()", "df.sort_values(by=...)", "df.order_by()", "df.arrange()"],
        "correct_answer": "B",
        "solution_text": "DataFrame.sort_values(by='column_name', ascending=True/False) is the standard Pandas method for sorting DataFrame values.",
        "step_marking_scheme": "1 mark for sort_values.",
    },

    # Class 10 - Social Science (SS)
    {
        "class_level": "10",
        "subject": "Social Science (SS)",
        "chapter_number": 1,
        "chapter_title": "The Rise of Nationalism in Europe",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "easy",
        "question_text": "Which treaty recognized Greece as an independent nation in 1832?",
        "options": [
            "Treaty of Vienna (1815)",
            "Treaty of Constantinople (1832)",
            "Treaty of Versailles (1919)",
            "Treaty of Paris (1783)",
        ],
        "correct_answer": "B",
        "solution_text": "The Treaty of Constantinople of 1832 recognized Greece as an independent nation following the Greek War of Independence.",
        "step_marking_scheme": "1 mark for Treaty of Constantinople.",
    },
    {
        "class_level": "10",
        "subject": "Social Science (SS)",
        "chapter_number": 1,
        "chapter_title": "Resources and Development",
        "question_type": "sa",
        "marks": 3,
        "difficulty": "medium",
        "question_text": "State any three methods commonly adopted for soil conservation in hilly and mountainous regions.",
        "options": None,
        "correct_answer": "Terrace farming, Contour plowing, Strip cropping/Shelter belts",
        "solution_text": "1. Terrace cultivation: Steps cut on slopes restrict water runoff and soil erosion (practiced in Western and Central Himalayas). 2. Contour plowing: Plowing along contour lines decelerates flow of water down slopes. 3. Shelter belts / Strip cropping: Planting rows of trees or strips of grass breaks the force of wind and binds topsoil.",
        "step_marking_scheme": "1 mark for each method with geographical explanation.",
    },

    # Class 10 - English
    {
        "class_level": "10",
        "subject": "English",
        "chapter_number": 1,
        "chapter_title": "A Letter to God (First Flight)",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "easy",
        "question_text": "Why did Lencho compare the heavy raindrops falling on his fields to 'new coins'?",
        "options": [
            "Because raindrops were shaped like gold coins",
            "Because the rain promised a rich crop harvest bringing prosperity",
            "Because money fell from the clouds",
            "Because rain was cold and round",
        ],
        "correct_answer": "B",
        "solution_text": "Lencho compared raindrops to coins because a timely shower would ensure a bountiful corn harvest, earning him money for his family.",
        "step_marking_scheme": "1 mark for correlation between harvest yield and monetary prosperity.",
    },

    # Class 10 - Hindi
    {
        "class_level": "10",
        "subject": "Hindi",
        "chapter_number": 1,
        "chapter_title": "नेताजी का चश्मा (क्षितिज भाग 2)",
        "question_type": "mcq",
        "marks": 1,
        "difficulty": "easy",
        "question_text": "हालदार साहब कस्बे से गुजरते समय नेताजी की मूर्ति पर क्या देखकर भावुक हो गए?",
        "options": [
            "मूर्ति पर सरकंडे का बना छोटा चश्मा",
            "मूर्ति पर सोने का चश्मा",
            "मूर्ति का टूटा हुआ चश्मा",
            "मूर्ति पर काला चश्मा",
        ],
        "correct_answer": "A",
        "solution_text": "हालदार साहब ने नेताजी की मूर्ति पर किसी बच्चे द्वारा सरकंडे का छोटा चश्मा पहनाया हुआ देखा, जिससे उन्हें अहसास हुआ कि देशभक्ति नई पीढ़ी में भी जीवित है।",
        "step_marking_scheme": "1 mark for identifying sarkande ka chashma.",
    },
]


def _build_cbse_blueprint(total_marks: int) -> List[Dict]:
    """Return standard CBSE sections blueprint matching total marks."""
    if total_marks <= 25:
        # Chapter Unit Test (25 Marks)
        return [
            {"section_name": "Section A", "section_title": "Multiple Choice Questions (MCQ)", "marks": 1, "count": 5},
            {"section_name": "Section B", "section_title": "Very Short Answer (VSA)", "marks": 2, "count": 3},
            {"section_name": "Section C", "section_title": "Short Answer (SA)", "marks": 3, "count": 3},
            {"section_name": "Section D", "section_title": "Long Answer (LA / Derivations)", "marks": 5, "count": 1},
        ]
    elif total_marks <= 50:
        # Periodic Assessment / Mid-Term Test (40 Marks)
        return [
            {"section_name": "Section A", "section_title": "Multiple Choice & Assertion-Reason", "marks": 1, "count": 8},
            {"section_name": "Section B", "section_title": "Very Short Answer (VSA)", "marks": 2, "count": 4},
            {"section_name": "Section C", "section_title": "Short Answer (SA)", "marks": 3, "count": 3},
            {"section_name": "Section D", "section_title": "Long Answer (LA)", "marks": 5, "count": 2},
            {"section_name": "Section E", "section_title": "Case-Based Integrated Question", "marks": 5, "count": 1},
        ]
    elif total_marks <= 75:
        # Official 70-Mark CBSE Science Paper (Physics / Chem / Bio)
        return [
            {"section_name": "Section A", "section_title": "Multiple Choice & Assertion-Reason", "marks": 1, "count": 16},
            {"section_name": "Section B", "section_title": "Very Short Answer (VSA)", "marks": 2, "count": 5},
            {"section_name": "Section C", "section_title": "Short Answer (SA)", "marks": 3, "count": 7},
            {"section_name": "Section D", "section_title": "Case-Based Integrated Units", "marks": 4, "count": 2},
            {"section_name": "Section E", "section_title": "Long Answer (LA / Derivations)", "marks": 5, "count": 3},
        ]
    else:
        # Official 80-Mark CBSE Paper (Maths / Commerce)
        return [
            {"section_name": "Section A", "section_title": "Multiple Choice Questions (MCQ)", "marks": 1, "count": 20},
            {"section_name": "Section B", "section_title": "Very Short Answer (VSA)", "marks": 2, "count": 5},
            {"section_name": "Section C", "section_title": "Short Answer (SA)", "marks": 3, "count": 6},
            {"section_name": "Section D", "section_title": "Long Answer (LA)", "marks": 5, "count": 4},
            {"section_name": "Section E", "section_title": "Case-Based Integrated Units", "marks": 4, "count": 3},
        ]


def _format_general_instructions(total_marks: int, duration_min: int) -> str:
    return (
        f"General Instructions:\n"
        f"1. This question paper contains 5 sections: Section A to Section E.\n"
        f"2. All questions are compulsory. Internal choice is provided in selected questions.\n"
        f"3. Section A consists of objective type questions carrying 1 mark each.\n"
        f"4. Section B consists of Very Short Answer (VSA) questions carrying 2 marks each.\n"
        f"5. Section C consists of Short Answer (SA) questions carrying 3 marks each.\n"
        f"6. Section D consists of Long Answer (LA) questions carrying 5 marks each.\n"
        f"7. Section E consists of Case-Based integrated assessment units.\n"
        f"8. Use of log tables is permitted if required; use of electronic calculators is strictly prohibited.\n"
        f"9. Time allowed: {duration_min} minutes. Maximum Marks: {total_marks}."
    )


def _paper_to_out(paper: m.QuestionPaper) -> s.QuestionPaperOut:
    sections_raw = []
    try:
        sections_raw = json.loads(paper.sections_json) if paper.sections_json else []
    except Exception:
        pass

    answer_key_raw = {}
    try:
        answer_key_raw = json.loads(paper.answer_key_json) if paper.answer_key_json else {}
    except Exception:
        pass

    tot_q = sum(len(sec.get("questions", [])) for sec in sections_raw)

    return s.QuestionPaperOut(
        id=paper.id,
        branch_id=paper.branch_id,
        branch_name=paper.branch.name if paper.branch else "Study Circle",
        batch_id=paper.batch_id,
        batch_name=paper.batch.name if paper.batch else None,
        title=paper.title,
        subject=paper.subject,
        class_level=paper.class_level,
        chapters_covered=paper.chapters_covered,
        total_marks=paper.total_marks,
        duration_minutes=paper.duration_minutes,
        difficulty=paper.difficulty,
        instructions=paper.instructions,
        sections=[s.SectionItem(**sec) for sec in sections_raw],
        answer_key=answer_key_raw,
        total_questions=tot_q,
        status=paper.status,
        created_by_name=paper.author.full_name if paper.author else "Faculty",
        created_at=paper.created_at,
    )


@router.get("", response_model=List[s.QuestionPaperOut])
def list_question_papers(
    class_level: Optional[str] = Query(None),
    subject: Optional[str] = Query(None),
    branch_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """List generated question papers scoped by role."""
    stmt = select(m.QuestionPaper).order_by(m.QuestionPaper.created_at.desc())

    if user.role != m.Role.super_admin.value:
        stmt = stmt.where(m.QuestionPaper.branch_id == user.branch_id)
    elif branch_id:
        stmt = stmt.where(m.QuestionPaper.branch_id == branch_id)

    if class_level:
        stmt = stmt.where(m.QuestionPaper.class_level == class_level)
    if subject:
        stmt = stmt.where(m.QuestionPaper.subject == subject)

    papers = db.scalars(stmt).all()
    return [_paper_to_out(p) for p in papers]


@router.get("/blueprints/defaults")
def get_default_blueprints():
    """Return standard CBSE blueprints by marks tier."""
    return {
        "25_unit_test": {
            "title": "25 Marks • Chapter Unit Test",
            "duration": 45,
            "total_marks": 25,
            "sections": _build_cbse_blueprint(25),
        },
        "40_periodic_test": {
            "title": "40 Marks • Periodic / Mid-Term Assessment",
            "duration": 90,
            "total_marks": 40,
            "sections": _build_cbse_blueprint(40),
        },
        "70_board_science": {
            "title": "70 Marks • Official CBSE Board (Physics / Chem / Bio)",
            "duration": 180,
            "total_marks": 70,
            "sections": _build_cbse_blueprint(70),
        },
        "80_board_maths": {
            "title": "80 Marks • Official CBSE Board (Maths / Commerce)",
            "duration": 180,
            "total_marks": 80,
            "sections": _build_cbse_blueprint(80),
        },
    }


@router.post("/generate", response_model=s.QuestionPaperOut, status_code=status.HTTP_201_CREATED)
def generate_question_paper(
    payload: s.GeneratePaperIn,
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*FACULTY_AND_ADMIN)),
):
    """AI-assisted generation of a CBSE Question Paper with custom or standard marking scheme."""
    branch_id = user.branch_id if user.role != m.Role.super_admin.value else (payload.branch_id or 1)

    if payload.custom_blueprint and len(payload.custom_blueprint) > 0:
        blueprint = [
            {
                "section_name": sec.section_name,
                "section_title": sec.section_title,
                "marks": sec.marks_per_question,
                "count": sec.question_count,
                "question_type": sec.question_type,
            }
            for sec in payload.custom_blueprint
        ]
        total_paper_marks = sum(sec["marks"] * sec["count"] for sec in blueprint)
    else:
        blueprint = _build_cbse_blueprint(payload.total_marks)
        total_paper_marks = payload.total_marks

    instructions = payload.instructions or _format_general_instructions(total_paper_marks, payload.duration_minutes)

    # Pull matching questions from repository
    candidate_questions = [
        q for q in CURATED_CBSE_QUESTIONS
        if q["class_level"] == payload.class_level and q["subject"].lower() == payload.subject.lower()
    ]
    # Fallback questions if subject is different
    if not candidate_questions:
        candidate_questions = [q for q in CURATED_CBSE_QUESTIONS if q["class_level"] == payload.class_level]
    if not candidate_questions:
        candidate_questions = CURATED_CBSE_QUESTIONS

    sections_data = []
    answer_key_dict = {}
    current_q_num = 1

    for bp in blueprint:
        sec_name = bp["section_name"]
        sec_title = bp["section_title"]
        sec_marks_per_q = bp["marks"]
        target_count = bp["count"]

        # Filter candidate questions matching type/marks
        matching = [q for q in candidate_questions if q["marks"] == sec_marks_per_q]
        if not matching:
            matching = candidate_questions

        section_questions = []
        for i in range(target_count):
            template = matching[i % len(matching)]
            q_obj = {
                "number": current_q_num,
                "question_type": template["question_type"],
                "marks": sec_marks_per_q,
                "question_text": template["question_text"],
                "options": template.get("options"),
                "correct_answer": template["correct_answer"],
                "solution_text": template["solution_text"],
                "step_marking_scheme": template.get("step_marking_scheme"),
            }
            section_questions.append(q_obj)

            if template.get("options") and len(template["correct_answer"]) == 1:
                answer_key_dict[str(current_q_num)] = template["correct_answer"]

            current_q_num += 1

        sections_data.append({
            "section_name": sec_name,
            "section_title": sec_title,
            "marks_per_question": sec_marks_per_q,
            "questions": section_questions,
            "total_section_marks": sec_marks_per_q * target_count,
        })

    # Derive chapter covered string
    ch_str = f"Chapters {', '.join(map(str, payload.chapter_numbers))}" if payload.chapter_numbers else "CBSE Term Syllabus"

    paper = m.QuestionPaper(
        branch_id=branch_id,
        batch_id=payload.batch_id,
        title=payload.title.strip(),
        subject=payload.subject.strip(),
        class_level=payload.class_level.strip(),
        chapters_covered=ch_str,
        total_marks=total_paper_marks,
        duration_minutes=payload.duration_minutes,
        difficulty=payload.difficulty,
        instructions=instructions,
        sections_json=json.dumps(sections_data),
        answer_key_json=json.dumps(answer_key_dict),
        status="generated",
        created_by=user.id,
    )
    db.add(paper)
    db.commit()
    db.refresh(paper)

    return _paper_to_out(paper)


@router.post("/{paper_id}/duplicate", response_model=s.QuestionPaperOut, status_code=status.HTTP_201_CREATED)
def duplicate_question_paper(
    paper_id: int,
    new_title: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*FACULTY_AND_ADMIN)),
):
    """Clone an existing question paper blueprint and question set."""
    paper = get_or_404(db, m.QuestionPaper, paper_id)
    if user.role != m.Role.super_admin.value and paper.branch_id != user.branch_id:
        raise HTTPException(status_code=403, detail="Cannot duplicate paper from another branch")

    title = new_title.strip() if new_title and new_title.strip() else f"Copy of {paper.title}"
    clone = m.QuestionPaper(
        branch_id=paper.branch_id,
        batch_id=paper.batch_id,
        title=title,
        subject=paper.subject,
        class_level=paper.class_level,
        chapters_covered=paper.chapters_covered,
        total_marks=paper.total_marks,
        duration_minutes=paper.duration_minutes,
        difficulty=paper.difficulty,
        instructions=paper.instructions,
        sections_json=paper.sections_json,
        answer_key_json=paper.answer_key_json,
        status="generated",
        created_by=user.id,
    )
    db.add(clone)
    db.commit()
    db.refresh(clone)
    return _paper_to_out(clone)


@router.put("/{paper_id}/questions/{question_number}", response_model=s.QuestionPaperOut)
def update_question_in_paper(
    paper_id: int,
    question_number: int,
    payload: s.UpdateQuestionIn,
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*FACULTY_AND_ADMIN)),
):
    """Edit question text, options, correct answer, or step marking scheme in a generated paper."""
    paper = get_or_404(db, m.QuestionPaper, paper_id)
    if user.role != m.Role.super_admin.value and paper.branch_id != user.branch_id:
        raise HTTPException(status_code=403, detail="Cannot edit paper from another branch")

    sections = json.loads(paper.sections_json) if paper.sections_json else []
    answer_key = json.loads(paper.answer_key_json) if paper.answer_key_json else {}

    found = False
    for sec in sections:
        for q in sec.get("questions", []):
            if q.get("number") == question_number:
                found = True
                if payload.question_text is not None:
                    q["question_text"] = payload.question_text.strip()
                if payload.options is not None:
                    q["options"] = payload.options
                if payload.correct_answer is not None:
                    q["correct_answer"] = payload.correct_answer.strip()
                    if q.get("options"):
                        answer_key[str(question_number)] = payload.correct_answer.strip()
                if payload.solution_text is not None:
                    q["solution_text"] = payload.solution_text.strip()
                if payload.step_marking_scheme is not None:
                    q["step_marking_scheme"] = payload.step_marking_scheme.strip()
                break
        if found:
            break

    if not found:
        raise HTTPException(status_code=404, detail=f"Question #{question_number} not found in paper")

    paper.sections_json = json.dumps(sections)
    paper.answer_key_json = json.dumps(answer_key)
    db.commit()
    db.refresh(paper)
    return _paper_to_out(paper)


@router.get("/{paper_id}", response_model=s.QuestionPaperOut)
def get_question_paper(
    paper_id: int,
    db: Session = Depends(get_db),
    user: m.User = Depends(get_current_user),
):
    """Get complete question paper with sections and marking scheme."""
    paper = get_or_404(db, m.QuestionPaper, paper_id)
    if user.role != m.Role.super_admin.value and paper.branch_id != user.branch_id:
        raise HTTPException(status_code=403, detail="Cannot access question paper from another branch")
    return _paper_to_out(paper)


@router.delete("/{paper_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_question_paper(
    paper_id: int,
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*FACULTY_AND_ADMIN)),
):
    """Delete question paper."""
    paper = get_or_404(db, m.QuestionPaper, paper_id)
    if user.role != m.Role.super_admin.value and paper.branch_id != user.branch_id:
        raise HTTPException(status_code=403, detail="Cannot delete paper from another branch")
    db.delete(paper)
    db.commit()


@router.post("/{paper_id}/convert-to-omr")
def convert_paper_to_omr(
    paper_id: int,
    batch_id: int = Query(...),
    exam_id: int = Query(...),
    db: Session = Depends(get_db),
    user: m.User = Depends(require_roles(*FACULTY_AND_ADMIN)),
):
    """Extract Section A MCQs and generate an official offline OMR bubble sheet."""
    paper = get_or_404(db, m.QuestionPaper, paper_id)
    batch = get_or_404(db, m.Batch, batch_id)
    exam = get_or_404(db, m.Exam, exam_id)

    sections = json.loads(paper.sections_json) if paper.sections_json else []
    sec_a = next((s for s in sections if s["section_name"] == "Section A"), None)
    if not sec_a or not sec_a.get("questions"):
        raise HTTPException(status_code=400, detail="Paper does not contain Section A MCQs for OMR conversion")

    mcq_questions = [q for q in sec_a["questions"] if q.get("options")]
    if not mcq_questions:
        raise HTTPException(status_code=400, detail="No multiple choice questions found with 4 options")

    num_q = len(mcq_questions)
    answer_key = {str(q["number"]): q["correct_answer"] for q in mcq_questions}

    omr = m.OMRSheet(
        branch_id=batch.branch_id,
        batch_id=batch.id,
        exam_id=exam.id,
        title=f"OMR - {paper.title[:100]}",
        subject=paper.subject,
        num_questions=num_q,
        options_per_question=4,
        correct_marks=1.0,
        negative_marks=0.25,
        answer_key=json.dumps(answer_key),
        created_by=user.id,
    )
    db.add(omr)
    db.commit()
    db.refresh(omr)

    return {
        "omr_sheet_id": omr.id,
        "title": omr.title,
        "num_questions": num_q,
        "answer_key": answer_key,
        "message": f"Successfully created OMR Bubble Sheet with {num_q} MCQ questions!",
    }


@router.get("/bank/sample", response_model=List[s.QuestionBankItemOut])
def get_sample_question_bank(
    class_level: Optional[str] = Query(None),
    subject: Optional[str] = Query(None),
    user: m.User = Depends(get_current_user),
):
    """Search questions in curated CBSE repository."""
    results = []
    for idx, q in enumerate(CURATED_CBSE_QUESTIONS):
        if class_level and q["class_level"] != class_level:
            continue
        if subject and q["subject"].lower() != subject.lower():
            continue
        results.append(
            s.QuestionBankItemOut(
                id=idx + 1,
                class_level=q["class_level"],
                subject=q["subject"],
                chapter_number=q["chapter_number"],
                chapter_title=q["chapter_title"],
                question_type=q["question_type"],
                marks=q["marks"],
                difficulty=q["difficulty"],
                question_text=q["question_text"],
                options=q.get("options"),
                correct_answer=q["correct_answer"],
                solution_text=q["solution_text"],
                step_marking_scheme=q.get("step_marking_scheme"),
                source="CBSE Official / Exemplar",
            )
        )
    return results
