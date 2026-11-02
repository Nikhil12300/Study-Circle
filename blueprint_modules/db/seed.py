import uuid
from sqlalchemy import select
from app.db.session import SessionLocal
from app.core.security import get_password_hash
from app.models.enums import RecordStatus
from app.models.institute import Institute
from app.models.branch import Branch
from app.models.user import User
from app.models.role import Role, Permission, UserRoleAssignment

PERMISSIONS = [
    ("institute:manage", "Manage institute settings and broad configurations"),
    ("branch:manage", "Create and manage branches"),
    ("users:manage", "Create and manage users and role assignments"),
    ("student:read", "View student records"),
    ("student:write", "Create and edit student records"),
    ("faculty:read", "View faculty profiles"),
    ("faculty:write", "Manage faculty profiles and assignments"),
    ("academics:manage", "Manage classes, streams, subjects, and batches"),
    ("attendance:read", "View student and faculty attendance"),
    ("attendance:write", "Mark and update attendance"),
    ("fee:read", "View fee accounts and installment ledgers"),
    ("fee:write", "Collect fees, generate receipts, and manage adjustments"),
    ("exam:manage", "Schedule exams and input student marks"),
    ("report:view", "Access analytics and reporting exports"),
]

ROLES = {
    "super_admin": {
        "name": "Super Administrator",
        "description": "Full access across all institutes and branches",
        "permissions": [p[0] for p in PERMISSIONS],
    },
    "institute_admin": {
        "name": "Institute Administrator",
        "description": "Full administrative access within an institute",
        "permissions": [p[0] for p in PERMISSIONS if p[0] != "institute:manage"],
    },
    "branch_admin": {
        "name": "Branch Administrator",
        "description": "Branch-level administrative access",
        "permissions": [
            "student:read", "student:write", "faculty:read", "faculty:write",
            "academics:manage", "attendance:read", "attendance:write",
            "fee:read", "fee:write", "exam:manage", "report:view"
        ],
    },
    "faculty": {
        "name": "Faculty",
        "description": "Access to assigned batches, timetable, and attendance marking",
        "permissions": ["student:read", "attendance:write", "attendance:read", "exam:manage"],
    },
    "cashier": {
        "name": "Fee Cashier",
        "description": "Access to student fee records and receipt generation",
        "permissions": ["student:read", "fee:read", "fee:write"],
    },
    "student": {
        "name": "Student",
        "description": "Read-only access to own timetable, attendance, marks, and fees",
        "permissions": ["attendance:read", "fee:read", "report:view"],
    },
}


def seed_database():
    db = SessionLocal()
    try:
        # 1. Seed Permissions
        perm_map = {}
        for code, desc in PERMISSIONS:
            perm = db.execute(select(Permission).where(Permission.code == code)).scalar_one_or_none()
            if not perm:
                perm = Permission(code=code, description=desc)
                db.add(perm)
                db.flush()
            perm_map[code] = perm

        # 2. Seed Roles
        role_map = {}
        for code, info in ROLES.items():
            role = db.execute(select(Role).where(Role.code == code)).scalar_one_or_none()
            if not role:
                role = Role(code=code, name=info["name"], description=info["description"])
                db.add(role)
                db.flush()

            # Attach permissions
            current_perm_ids = {p.id for p in role.permissions}
            for p_code in info["permissions"]:
                p_obj = perm_map.get(p_code)
                if p_obj and p_obj.id not in current_perm_ids:
                    role.permissions.append(p_obj)

            role_map[code] = role

        # 3. Seed Default Institute
        inst = db.execute(select(Institute).where(Institute.name == "Study Circle Main Campus")).scalar_one_or_none()
        if not inst:
            inst = Institute(
                name="Study Circle Main Campus",
                legal_name="Study Circle Educational Trust",
                email="admin@studycircle.local",
                phone="+919876543210",
                timezone="Asia/Kolkata",
                currency="INR",
                status=RecordStatus.ACTIVE,
            )
            db.add(inst)
            db.flush()

        # 4. Seed Default Branch
        branch = db.execute(
            select(Branch).where(
                Branch.institute_id == inst.id,
                Branch.code == "HQ01",
            )
        ).scalar_one_or_none()
        if not branch:
            branch = Branch(
                institute_id=inst.id,
                code="HQ01",
                name="Headquarters Branch",
                email="hq@studycircle.local",
                phone="+919876543210",
                address_line1="123 Knowledge Avenue",
                city="Pune",
                state="Maharashtra",
                postal_code="411001",
                timezone="Asia/Kolkata",
                status=RecordStatus.ACTIVE,
            )
            db.add(branch)
            db.flush()

        # 5. Seed Super Admin User
        admin_email = "admin@studycircle.com"
        admin = db.execute(select(User).where(User.email == admin_email)).scalar_one_or_none()
        if not admin:
            admin = User(
                full_name="System Superadmin",
                email=admin_email,
                phone="+919000000000",
                password_hash=get_password_hash("Admin@123456"),
                status=RecordStatus.ACTIVE,
            )
            db.add(admin)
            db.flush()

            # Assign superadmin role at institute level
            assignment = UserRoleAssignment(
                user_id=admin.id,
                institute_id=inst.id,
                branch_id=None,  # Institute-wide
                role_id=role_map["super_admin"].id,
            )
            db.add(assignment)

        db.commit()
        print("Database seeded successfully!")
    except Exception as e:
        db.rollback()
        print(f"Error seeding database: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed_database()
