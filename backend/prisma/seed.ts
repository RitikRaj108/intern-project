
/**
 * Prisma Seed Script - LARGE SCALE HARYANA/UP/BIHAR DATASET
 *
 * Creates thousands of records with focus on districts in Haryana, Uttar Pradesh, and Bihar.
 * Run with: npx prisma db seed
 *
 * SCALED DATA STRUCTURE:
 * - 16 Districts (Haryana + Uttar Pradesh + Bihar with uneven distribution)
 * - 4000 Schools
 * - 18000+ Users (very uneven distribution for histogram)
 * - 15000 Teachers
 * - 4000 Headmasters
 * - 25000+ Teaching Assignments
 * - 8000 Non-Teaching Staff (avg 2 per school)
 * - 20000 Student Strength records (5 classes × 4000 schools)
 * - 2000 Tasks for delivery officers
 * - 5000+ Task Events
 * - 3000 Audit Logs
 * - 1500 Events
 * - 2500 Event Invitations
 * - 1000 Notices
 * - 800 Circulars
 * - 500 Helpdesk Tickets
 * - 1500 Notification Logs
 * - 800 Paper Setter Selections
 * - 500 Bank Details
 * - 300 User Stars
 * - 600 Form Submissions
 */

import { env } from '@/env.validation';
import { PrismaClient, UserRole, Gender, TaskStatus, EventType, FacultyType, ApprovalStatus, InvitationStatus, SelectionStatus, FormSubmissionStatus, NoticeType, SchoolEventType, ExamTrackerEventType, SubjectCategory, ExamClass, ExamType } from '@prisma/client';
import * as bcrypt from 'bcrypt';

// Neon DB fix: extend timeouts for large seed operations to prevent polling errors
const databaseUrl = process.env.DATABASE_URL || '';
const separator = databaseUrl.includes('?') ? '&' : '?';
const seedUrl = `${databaseUrl}${separator}connect_timeout=120&pool_timeout=120&statement_timeout=300000`;

const prisma = new PrismaClient({
    datasources: { db: { url: seedUrl } },
    log: ['warn', 'error'],
});

// ==================== HELPER FUNCTIONS ====================

const randomElement = <T>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];
const randomInt = (min: number, max: number): number => Math.floor(Math.random() * (max - min + 1)) + min;
const randomDecimal = (min: number, max: number, decimals: number = 7): number =>
    parseFloat((Math.random() * (max - min) + min).toFixed(decimals));
const randomBoolean = (probability: number = 0.5): boolean => Math.random() < probability;

// Weighted random selection
const weightedRandom = <T>(items: T[], weights: number[]): T => {
    const totalWeight = weights.reduce((a, b) => a + b, 0);
    let random = Math.random() * totalWeight;
    for (let i = 0; i < items.length; i++) {
        random -= weights[i];
        if (random <= 0) return items[i];
    }
    return items[items.length - 1];
};

// ==================== DATA ARRAYS ====================

const firstNames = [
    'Aarav', 'Vivaan', 'Aditya', 'Vihaan', 'Arjun', 'Sai', 'Reyansh', 'Ayaan', 'Krishna', 'Ishaan',
    'Ananya', 'Aadhya', 'Myra', 'Aanya', 'Diya', 'Pari', 'Sara', 'Ira', 'Aisha', 'Navya',
    'Rahul', 'Amit', 'Suresh', 'Ramesh', 'Vijay', 'Sanjay', 'Priya', 'Neha', 'Sunita', 'Kavita',
    'Rajesh', 'Mahesh', 'Ganesh', 'Dinesh', 'Rakesh', 'Pooja', 'Deepa', 'Rekha', 'Seema', 'Geeta',
    'Vikas', 'Ravi', 'Ajay', 'Prakash', 'Manoj', 'Ashok', 'Pankaj', 'Suman', 'Anjali', 'Ritu',
    // Additional names common in Haryana/UP/Bihar
    'Pawan', 'Manish', 'Sandeep', 'Vivek', 'Ankit', 'Abhishek', 'Sonu', 'Nitin', 'Deepak',
    'Sachin', 'Vikas', 'Akhilesh', 'Rohit', 'Shubham', 'Gaurav', 'Bablu',
    'Rani', 'Poonam', 'Kiran', 'Preeti', 'Nisha', 'Soni', 'Shalini',
    'Neelam', 'Suman', 'Sapna', 'Khushboo', 'Meenu', 'Komal', 'Priyanka'
];

const lastNames = [
    'Sharma', 'Verma', 'Gupta', 'Singh', 'Kumar', 'Patel', 'Das', 'Reddy', 'Rao', 'Nair',
    // Additional surnames common in Haryana/UP/Bihar
    'Yadav', 'Chaudhary', 'Jha', 'Mishra', 'Tiwari', 'Pandey', 'Saxena', 'Srivastava', 'Tripathi',
    'Shukla', 'Rastogi', 'Sinha', 'Bhardwaj', 'Agarwal', 'Kushwaha', 'Rajput', 'Maurya',
    'Paswan', 'Thakur', 'Ranjan', 'Dubey', 'Kashyap', 'Tyagi', 'Dahiya', 'Malik', 'Punia',
    'Hooda', 'Rathi', 'Beniwal', 'Sangwan', 'Tanwar', 'Kadian', 'Dalal', 'Rana', 'Narwal'
];

// Districts across Haryana, Uttar Pradesh, and Bihar with uneven weights.
// Larger weights = more users/schools in that district
const districtSeedData = [
    { name: 'Gurugram', state: 'Haryana', weight: 16 },
    { name: 'Faridabad', state: 'Haryana', weight: 14 },
    { name: 'Hisar', state: 'Haryana', weight: 9 },
    { name: 'Karnal', state: 'Haryana', weight: 8 },
    { name: 'Rohtak', state: 'Haryana', weight: 7 },
    { name: 'Lucknow', state: 'Uttar Pradesh', weight: 18 },
    { name: 'Kanpur Nagar', state: 'Uttar Pradesh', weight: 15 },
    { name: 'Ghaziabad', state: 'Uttar Pradesh', weight: 13 },
    { name: 'Varanasi', state: 'Uttar Pradesh', weight: 12 },
    { name: 'Prayagraj', state: 'Uttar Pradesh', weight: 10 },
    { name: 'Agra', state: 'Uttar Pradesh', weight: 9 },
    { name: 'Patna', state: 'Bihar', weight: 17 },
    { name: 'Gaya', state: 'Bihar', weight: 11 },
    { name: 'Muzaffarpur', state: 'Bihar', weight: 10 },
    { name: 'Bhagalpur', state: 'Bihar', weight: 8 },
    { name: 'Darbhanga', state: 'Bihar', weight: 7 },
];

const districtWeights = districtSeedData.map(d => d.weight);
const districtWeightTotal = districtWeights.reduce((a, b) => a + b, 0);

const schoolPrefixes = ['Government', 'State', 'Public', 'Central', 'Model', 'Higher Secondary', 'Senior Secondary', 'Kendriya Vidyalaya', 'Baptist', 'Christian', 'St. Joseph', 'St. Mary', 'Don Bosco'];
const schoolSuffixes = ['High School', 'Higher Secondary School', 'Vidyalaya', 'Academy', 'Institution', 'School', 'College'];

const designations = [
    'Principal', 'Vice Principal', 'Senior Teacher', 'Teacher', 'Assistant Teacher',
    'Head of Department', 'Lecturer', 'PGT', 'TGT', 'Primary Teacher', 'Subject Teacher'
];

const qualifications = [
    'M.Ed', 'B.Ed', 'M.A.', 'M.Sc.', 'M.Com.', 'Ph.D.', 'B.A.', 'B.Sc.', 'B.Com.',
    'M.Phil.', 'NET', 'SET', 'D.Ed', 'M.A. (English)', 'M.Sc. (Mathematics)', 'M.Sc. (Physics)'
];

const subjects = [
    'Mathematics', 'Physics', 'Chemistry', 'Biology', 'English', 'Hindi', 'Alternative English', 'Sanskrit',
    'History', 'Geography', 'Political Science', 'Economics', 'Computer Science', 'Accountancy',
    'Business Studies', 'Physical Education', 'Music', 'Art', 'Environmental Science', 'Social Science'
];

const nonTeachingRoles = [
    'Clerk', 'Accountant', 'Peon', 'Watchman', 'Lab Assistant', 'Librarian',
    'Office Assistant', 'Computer Operator', 'Store Keeper', 'Driver', 'Sweeper', 'Mali'
];

const locations = [
    'State Education Board Office', 'District Education Office', 'Police Station', 'Post Office',
    'Government School', 'Exam Center', 'Administrative Building', 'Storage Facility',
    'Treasury Office', 'Sub-Divisional Office'
];

const schoolEventTypes: SchoolEventType[] = [
    SchoolEventType.MEETING,
    SchoolEventType.EXAM,
    SchoolEventType.HOLIDAY,
    SchoolEventType.SEMINAR,
    SchoolEventType.WORKSHOP,
    SchoolEventType.SPORTS,
    SchoolEventType.CULTURAL,
    SchoolEventType.OTHER,
];

const activityTypes = [
    'Teachers Training Program',
    'Parent-Teacher Meeting',
    'Annual Day Celebration',
    'Sports Day',
    'Science Exhibition',
    'Cultural Festival',
    'Workshop on NEP 2020',
    'Orientation Program',
    'Republic Day Celebration',
    'Independence Day Celebration',
    'Career Guidance Seminar',
    'Health Camp',
    'Environmental Awareness Program',
    'Chhath Festival Celebration',
    'Surajkund Mela Outreach',
];

const unsplashEventPhotos = [
    'https://images.unsplash.com/photo-1540575467063-178a50e2fd87?w=800&q=80',
    'https://images.unsplash.com/photo-1577896851231-70ef18881754?w=800&q=80',
    'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?w=800&q=80',
    'https://images.unsplash.com/photo-1509062522246-3755977927d7?w=800&q=80',
    'https://images.unsplash.com/photo-1546410531-bb4caa6b424d?w=800&q=80',
    'https://images.unsplash.com/photo-1571260899304-425eee4c7efc?w=800&q=80',
    'https://images.unsplash.com/photo-1427504494785-3a9ca7044f45?w=800&q=80',
    'https://images.unsplash.com/photo-1517486808906-6ca8b3f04846?w=800&q=80',
    'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?w=800&q=80',
    'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=800&q=80',
];

// Unsplash portrait photos for user profile pictures
const unsplashProfileMale = [
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&q=80',
    'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=200&q=80',
    'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&q=80',
    'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=200&q=80',
    'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=200&q=80',
    'https://images.unsplash.com/photo-1560250097-0b93528c311a?w=200&q=80',
    'https://images.unsplash.com/photo-1596075780750-81249df16d19?w=200&q=80',
    'https://images.unsplash.com/photo-1566492031773-4f4e44671857?w=200&q=80',
    'https://images.unsplash.com/photo-1583195764036-6dc248ac07d9?w=200&q=80',
    'https://images.unsplash.com/photo-1531891437562-4301cf35b7e4?w=200&q=80',
];

const unsplashProfileFemale = [
    'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&q=80',
    'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=200&q=80',
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&q=80',
    'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=200&q=80',
    'https://images.unsplash.com/photo-1531746020798-e6953c6e8e04?w=200&q=80',
    'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&q=80',
    'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&q=80',
    'https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?w=200&q=80',
    'https://images.unsplash.com/photo-1487412720507-e7ab37603c6f?w=200&q=80',
    'https://images.unsplash.com/photo-1546961342-ea5f71b193f3?w=200&q=80',
];

// Unsplash photos for QPT tracker events (schools, offices, paper handling)
const unsplashTrackerPhotos = [
    'https://images.unsplash.com/photo-1434030216411-0b793f4b4173?w=800&q=80',
    'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?w=800&q=80',
    'https://images.unsplash.com/photo-1606326608606-aa0b62935f2b?w=800&q=80',
    'https://images.unsplash.com/photo-1554224155-6726b3ff858f?w=800&q=80',
    'https://images.unsplash.com/photo-1568667256549-094345857637?w=800&q=80',
    'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=800&q=80',
    'https://images.unsplash.com/photo-1580582932707-520aed937b7b?w=800&q=80',
    'https://images.unsplash.com/photo-1585241936939-be4099591252?w=800&q=80',
];

const noticeTypes: NoticeType[] = [
    NoticeType.GENERAL,
    NoticeType.PAPER_SETTER,
    NoticeType.PAPER_CHECKER,
    NoticeType.INVITATION,
    NoticeType.PUSH_NOTIFICATION,
];

const formTypes = ['6A', '6B', '6C_LOWER', '6C_HIGHER', '6D'];

// ==================== GENERATORS ====================

const generateName = (): string => `${randomElement(firstNames)} ${randomElement(lastNames)}`;
const generateEmail = (index: number): string => `user${index}_${Date.now() % 100000}@example.com`;
const generatePhone = (index: number): string => `${randomInt(70000, 99999)}${String(index).padStart(5, '0')}`;
const generateSchoolName = (district: string, index: number): string =>
    `${randomElement(schoolPrefixes)} ${randomElement(schoolSuffixes)}, ${district} #${index}`;
const generateRegCode = (index: number): string => `SCH${String(index).padStart(6, '0')}`;
const generatePackCode = (index: number): string => `SP${new Date().getFullYear()}${String(index).padStart(6, '0')}`;
const generateCircularNo = (index: number): string => `CIRC/${new Date().getFullYear()}/${String(index).padStart(4, '0')}`;
const generateImageHash = (): string =>
    Array.from({ length: 64 }, () => randomElement('0123456789abcdef'.split(''))).join('');

const generateDate = (startYear: number, endYear: number): Date => {
    const start = new Date(startYear, 0, 1).getTime();
    const end = new Date(endYear, 11, 31).getTime();
    return new Date(start + Math.random() * (end - start));
};

const generateFutureDate = (daysAhead: number): Date => {
    const now = new Date();
    now.setDate(now.getDate() + randomInt(1, daysAhead));
    return now;
};

// Batch processing helper
const processBatch = async <T>(
    items: T[],
    batchSize: number,
    processor: (batch: T[]) => Promise<void>
): Promise<void> => {
    for (let i = 0; i < items.length; i += batchSize) {
        const batch = items.slice(i, i + batchSize);
        await processor(batch);
    }
};

// ==================== MAIN SEEDING FUNCTION ====================

async function main() {
    console.log('🌱 Starting database seeding with LARGE SCALE HARYANA/UP/BIHAR data...\n');

    // Clear existing data
    console.log('🗑️  Clearing existing data...');
    await prisma.examSchedule.deleteMany();
    await prisma.formSubmission.deleteMany();
    await prisma.userStar.deleteMany();
    await prisma.bankDetails.deleteMany();
    await prisma.paperSetterSelection.deleteMany();
    await prisma.notificationLog.deleteMany();
    await prisma.helpdesk.deleteMany();
    await prisma.circularSchool.deleteMany();  // M2M join table - delete before circulars
    await prisma.circular.deleteMany();
    await prisma.noticeRecipient.deleteMany();
    await prisma.notice.deleteMany();
    await prisma.eventInvitation.deleteMany();
    await prisma.event.deleteMany();
    await prisma.auditLog.deleteMany();
    await prisma.taskEvent.deleteMany();
    await prisma.agentCurrentLocation.deleteMany();
    await prisma.agentLocationHistory.deleteMany();
    await prisma.attendance.deleteMany();
    await prisma.task.deleteMany();
    await prisma.studentStrength.deleteMany();
    await prisma.nonTeachingStaff.deleteMany();
    await prisma.teachingAssignment.deleteMany();
    await prisma.faculty.deleteMany();
    await prisma.examTrackerEvent.deleteMany();
    await prisma.examCenter.deleteMany();
    await prisma.subject.deleteMany();
    await prisma.school.deleteMany();
    await prisma.refreshToken.deleteMany();
    await prisma.district.deleteMany();
    await prisma.user.deleteMany();
    console.log('✅ Existing data cleared\n');

    const plainPassword = '12345678';
    const isProduction = process.env.NODE_ENV === 'production';
    const password = isProduction ? await bcrypt.hash(plainPassword, 10) : plainPassword;
    console.log(`🔐 Password mode: ${isProduction ? 'BCRYPT HASHED (production)' : 'PLAIN TEXT (development)'}\n`);

    // ==================== ADMIN, SUBJECT COORDINATOR, ASSISTANT (KEEP INTACT) ====================
    console.log('Creating Admin, Subject Coordinators, Assistants...');
    await prisma.user.create({ data: { name: 'Bittu Raja', email: 'bittu-raja@gmail.com', password: password, role: 'ADMIN', is_active: true, phone: '1234567890', gender: 'MALE', profile_image_url: 'https://cloud.appwrite.io/v1/storage/buckets/69713da5003bc351cdad/files/6996d815001151208f52/view?project=69711b25002e71bb9eae&mode=admin', created_at: new Date() } });
    // Subject Coordinator with assigned subject and class group
    await prisma.user.create({
        data: {
            name: 'Viraj Bhardwaj',
            email: 'viraj@gmail.com',
            password: password,
            role: 'SUBJECT_COORDINATOR',
            is_active: true,
            phone: '9896008137',
            gender: 'MALE',
            profile_image_url: 'https://cloud.appwrite.io/v1/storage/buckets/69713da5003bc351cdad/files/69954c66000ab08704c6/view?project=69711b25002e71bb9eae&mode=admin',
            coordinator_subject: 'Mathematics',
            coordinator_class_group: '11-12',
            created_at: new Date()
        }
    });

    // Assistant
    await prisma.user.create({ data: { name: 'Ritik Raj', email: 'ritik-raj@gmail.com', password: password, role: 'ASSISTANT', is_active: true, phone: '9876543210', gender: 'MALE', profile_image_url: 'https://cloud.appwrite.io/v1/storage/buckets/69713da5003bc351cdad/files/69954d0900384834c7ed/view?project=69711b25002e71bb9eae&mode=admin', created_at: new Date() } });
    // Second Subject Coordinator
    await prisma.user.create({
        data: {
            name: 'Priyanshu Gupta',
            email: 'pri@gmail.com',
            password: password,
            role: 'SUBJECT_COORDINATOR',
            is_active: true,
            phone: '9876501234',
            gender: 'MALE',
            profile_image_url: 'https://cloud.appwrite.io/v1/storage/buckets/69713da5003bc351cdad/files/6987171300319c9aa594/view?project=69711b25002e71bb9eae&mode=admin',
            coordinator_subject: 'Economics',
            coordinator_class_group: '8-10',
            created_at: new Date()
        }
    });

    // Bulk Subject Coordinators — one per remaining subject (Mathematics + Economics already covered above)
    const remainingSubjectsForCoordinators = subjects.filter(s => s !== 'Mathematics' && s !== 'Economics');
    const classGroups = ['8-10', '11-12'];
    let scPhoneIdx = 100;
    for (const subj of remainingSubjectsForCoordinators) {
        const gender = randomElement(['MALE', 'FEMALE'] as Gender[]);
        const classGroup = randomElement(classGroups);
        await prisma.user.create({
            data: {
                name: generateName(),
                email: `sc_${subj.toLowerCase().replace(/\s+/g, '_')}_${scPhoneIdx}@example.com`,
                password: password,
                role: 'SUBJECT_COORDINATOR',
                is_active: true,
                phone: `98001${String(scPhoneIdx).padStart(5, '0')}`,
                gender,
                coordinator_subject: subj,
                coordinator_class_group: classGroup,
                created_at: new Date()
            }
        });
        scPhoneIdx++;
    }

    // Bulk Assistants (100)
    const ASSISTANT_BULK_COUNT = 100;
    const assistantData = Array.from({ length: ASSISTANT_BULK_COUNT }, (_, i) => {
        const gender = randomElement(['MALE', 'FEMALE'] as Gender[]);
        return {
            name: generateName(),
            email: `assistant_${i + 1}@example.com`,
            password: password,
            role: 'ASSISTANT' as UserRole,
            is_active: true,
            phone: `99001${String(i).padStart(5, '0')}`,
            gender,
            created_at: new Date()
        };
    });
    await prisma.user.createMany({ data: assistantData });

    console.log(`✅ Admin, ${remainingSubjectsForCoordinators.length + 2} Subject Coordinators, ${ASSISTANT_BULK_COUNT + 1} Assistants created\n`);

    // ==================== DISTRICTS (Haryana + UP + Bihar) ====================
    console.log('🗺️  Creating 16 districts across Haryana, Uttar Pradesh, and Bihar...');
    const districts = await Promise.all(
        districtSeedData.map((d) =>
            prisma.district.create({
                data: {
                    name: d.name,
                    state: d.state,
                    created_at: generateDate(2018, 2022),
                }
            })
        )
    );
    console.log(`✅ Created ${districts.length} districts\n`);

    // Create district lookup with weights
    const districtData = districts.map((d, i) => ({
        ...d,
        weight: districtSeedData[i].weight
    }));

    const getWeightedDistrict = () => {
        return weightedRandom(districtData, districtData.map(d => d.weight));
    };

    // ==================== SCHOOLS (4000 records - weighted by district) ====================
    console.log('🏫 Creating 4000 schools (weighted distribution)...');
    const schoolData: { name: string; registration_code: string; district_id: string; created_at: Date }[] = [];

    for (let i = 0; i < 4000; i++) {
        const district = getWeightedDistrict();
        schoolData.push({
            name: generateSchoolName(district.name, i),
            registration_code: generateRegCode(i),
            district_id: district.id,
            created_at: generateDate(2010, 2023),
        });
    }

    // Insert in batches
    await processBatch(schoolData, 500, async (batch) => {
        await prisma.school.createMany({ data: batch });
    });

    const schools = await prisma.school.findMany();
    console.log(`✅ Created ${schools.length} schools\n`);

    // Print school distribution by district
    console.log('📊 School distribution by district:');
    for (const d of districtData) {
        const count = schools.filter(s => s.district_id === d.id).length;
        console.log(`   ${d.name}: ${count} schools`);
    }
    console.log('');

    // ==================== SUBJECTS (all subjects × class levels 8-12) ====================
    console.log('📖 Creating subjects for class levels 8-12...');
    const subjectClassLevels = [8, 9, 10, 11, 12];
    const subjectData: { name: string; class_level: number; is_active: boolean; created_at: Date }[] = [];

    for (const subjectName of subjects) {
        for (const classLevel of subjectClassLevels) {
            subjectData.push({
                name: subjectName,
                class_level: classLevel,
                is_active: true,
                created_at: generateDate(2023, 2025),
            });
        }
    }

    await prisma.subject.createMany({ data: subjectData });
    console.log(`✅ Created ${subjectData.length} subjects (${subjects.length} subjects × ${subjectClassLevels.length} class levels)\n`);

    // ==================== USERS (18000+ records with VERY UNEVEN distribution) ====================
    console.log('👥 Creating 18000+ users with uneven district distribution...');

    // User counts (no bulk SUPER_ADMIN or ADMIN — only Ritik Raj created above)
    const SEBA_OFFICER_COUNT = 500;
    const HEADMASTER_COUNT = 4000; // One per school approximately
    const TEACHER_COUNT = 15000;

    const totalUsers = SEBA_OFFICER_COUNT +
        HEADMASTER_COUNT + TEACHER_COUNT;

    // Create uneven distribution - some districts have 10x more than others
    // This creates a nice histogram with varying bar heights
    const userDistribution: { district: typeof districtData[0]; count: number }[] = [];

    // Calculate user counts per district based on weights
    let assignedUsers = 0;
    for (let i = 0; i < districtData.length; i++) {
        const d = districtData[i];
        let count: number;
        if (i === districtData.length - 1) {
            count = TEACHER_COUNT - assignedUsers;
        } else {
            count = Math.floor((d.weight / districtWeightTotal) * TEACHER_COUNT);
        }
        userDistribution.push({ district: d, count });
        assignedUsers += count;
    }

    console.log('📊 Planned teacher distribution by district:');
    userDistribution.forEach(ud => {
        console.log(`   ${ud.district.name}: ${ud.count} teachers (weight: ${ud.district.weight})`);
    });
    console.log('');

    // Create users in batches by role
    const allUserData: {
        name: string;
        email: string;
        password: string;
        phone: string;
        role: UserRole;
        gender: Gender;
        is_active: boolean;
        device_id: string | null;
        profile_image_url: string | null;
        created_at: Date;
        districtId?: string;
    }[] = [];

    const getProfilePic = (gender: Gender): string | null => {
        if (!randomBoolean(0.3)) return null; // 30% chance of having a profile pic
        return gender === 'MALE' ? randomElement(unsplashProfileMale) : randomElement(unsplashProfileFemale);
    };

    let userIndex = 0;

    // SEBA_OFFICER (500) - distributed by district weight
    for (let i = 0; i < SEBA_OFFICER_COUNT; i++) {
        const district = getWeightedDistrict();
        const gender = randomElement(['MALE', 'FEMALE'] as Gender[]);
        allUserData.push({
            name: generateName(),
            email: generateEmail(userIndex),
            password: password,
            phone: generatePhone(userIndex),
            role: 'SEBA_OFFICER',
            gender,
            is_active: randomBoolean(0.95),
            device_id: `device_${userIndex}`,
            profile_image_url: getProfilePic(gender),
            created_at: generateDate(2022, 2025),
            districtId: district.id,
        });
        userIndex++;
    }

    // HEADMASTER (4000) - one per school ideally
    for (let i = 0; i < HEADMASTER_COUNT; i++) {
        const district = getWeightedDistrict();
        const gender = randomElement(['MALE', 'FEMALE'] as Gender[]);
        allUserData.push({
            name: generateName(),
            email: generateEmail(userIndex),
            password: password,
            phone: generatePhone(userIndex),
            role: 'HEADMASTER',
            gender,
            is_active: randomBoolean(0.96),
            device_id: null,
            profile_image_url: getProfilePic(gender),
            created_at: generateDate(2020, 2025),
            districtId: district.id,
        });
        userIndex++;
    }

    // TEACHER (15000) - distributed VERY unevenly by district
    for (const ud of userDistribution) {
        for (let i = 0; i < ud.count; i++) {
            const gender = randomElement(['MALE', 'FEMALE'] as Gender[]);
            allUserData.push({
                name: generateName(),
                email: generateEmail(userIndex),
                password: password,
                phone: generatePhone(userIndex),
                role: 'TEACHER',
                gender,
                is_active: randomBoolean(0.94),
                device_id: null,
                profile_image_url: getProfilePic(gender),
                created_at: generateDate(2019, 2025),
                districtId: ud.district.id,
            });
            userIndex++;
        }
    }

    // NOTE: CENTER_SUPERINTENDENT is NOT a real role. CS users are headmasters/teachers
    // with is_center_superintendent=true, assigned via ExamCenter records (seeded below).

    // Insert users in batches
    console.log(`📝 Inserting ${allUserData.length} users in batches...`);
    await processBatch(allUserData, 500, async (batch) => {
        await prisma.user.createMany({
            data: batch.map(({ districtId, ...user }) => user)
        });
    });

    const users = await prisma.user.findMany();
    console.log(`✅ Created ${users.length} users\n`);

    // Filter users by role
    const admins = users.filter(u => u.role === 'ADMIN' || u.role === 'SUPER_ADMIN' || u.role === 'SUBJECT_COORDINATOR' || u.role === 'ASSISTANT');
    const sebaOfficers = users.filter(u => u.role === 'SEBA_OFFICER');
    const headmasters = users.filter(u => u.role === 'HEADMASTER');
    const teachers = users.filter(u => u.role === 'TEACHER');


    console.log('📊 User role distribution:');
    console.log(`   ADMIN: ${users.filter(u => u.role === 'ADMIN').length}`);
    console.log(`   SUBJECT_COORDINATOR: ${users.filter(u => u.role === 'SUBJECT_COORDINATOR').length}`);
    console.log(`   ASSISTANT: ${users.filter(u => u.role === 'ASSISTANT').length}`);
    console.log(`   SEBA_OFFICER: ${sebaOfficers.length}`);
    console.log(`   HEADMASTER: ${headmasters.length}`);
    console.log(`   TEACHER: ${teachers.length}`);

    console.log('');

    // ==================== FACULTY (15000+ records) ====================
    console.log('👨‍🏫 Creating faculty records for teachers and headmasters...');

    const facultyData: {
        user_id: string;
        school_id: string;
        faculty_type: FacultyType;
        designation: string;
        highest_qualification: string;
        years_of_experience: number;
        approval_status: ApprovalStatus;
        approved_by: string | null;
        is_profile_locked: boolean;
        created_at: Date;
    }[] = [];

    // Assign headmasters to schools (1:1)
    for (let i = 0; i < Math.min(headmasters.length, schools.length); i++) {
        facultyData.push({
            user_id: headmasters[i].id,
            school_id: schools[i].id,
            faculty_type: 'NON_TEACHING',
            designation: 'Principal',
            highest_qualification: randomElement(qualifications),
            years_of_experience: randomInt(10, 35),
            approval_status: randomBoolean(0.95) ? 'APPROVED' : randomElement(['PENDING', 'REJECTED'] as ApprovalStatus[]),
            approved_by: randomBoolean(0.95) ? randomElement(admins).id : null,
            is_profile_locked: randomBoolean(0.8),
            created_at: generateDate(2020, 2025),
        });
    }

    // Assign teachers to schools (distributed based on school's district weight)
    // Each school gets approximately 3-4 teachers on average
    const schoolsById = new Map(schools.map(s => [s.id, s]));

    for (let i = 0; i < teachers.length; i++) {
        const school = schools[i % schools.length];
        facultyData.push({
            user_id: teachers[i].id,
            school_id: school.id,
            faculty_type: 'TEACHING',
            designation: randomElement(designations.filter(d => d !== 'Principal')),
            highest_qualification: randomElement(qualifications),
            years_of_experience: randomInt(1, 30),
            approval_status: randomBoolean(0.90) ? 'APPROVED' : randomElement(['PENDING', 'REJECTED'] as ApprovalStatus[]),
            approved_by: randomBoolean(0.90) ? randomElement(admins).id : null,
            is_profile_locked: randomBoolean(0.7),
            created_at: generateDate(2020, 2025),
        });
    }

    console.log(`📝 Inserting ${facultyData.length} faculty records in batches...`);
    await processBatch(facultyData, 500, async (batch) => {
        await prisma.faculty.createMany({ data: batch });
    });

    const faculties = await prisma.faculty.findMany();
    console.log(`✅ Created ${faculties.length} faculty records\n`);

    // ==================== TEACHING ASSIGNMENTS (25000+ records) ====================
    console.log('📚 Creating teaching assignments...');
    const classLevels = [8, 9, 10, 11, 12];
    const teachingFaculty = faculties.filter(f => f.faculty_type === 'TEACHING');
    const assignmentSet = new Set<string>();
    const teachingAssignments: { faculty_id: string; class_level: number; subject: string }[] = [];

    // Each teaching faculty gets 1-3 assignments
    for (const faculty of teachingFaculty) {
        const numAssignments = randomInt(1, 3);
        for (let j = 0; j < numAssignments; j++) {
            const classLevel = randomElement(classLevels);
            const subject = randomElement(subjects);
            const key = `${faculty.id}-${classLevel}-${subject}`;

            if (!assignmentSet.has(key)) {
                assignmentSet.add(key);
                teachingAssignments.push({
                    faculty_id: faculty.id,
                    class_level: classLevel,
                    subject: subject,
                });
            }
        }
    }

    console.log(`📝 Inserting ${teachingAssignments.length} teaching assignments in batches...`);
    await processBatch(teachingAssignments, 1000, async (batch) => {
        await prisma.teachingAssignment.createMany({ data: batch });
    });
    console.log(`✅ Created ${teachingAssignments.length} teaching assignments\n`);

    // ==================== NON-TEACHING STAFF (8000 records - avg 2 per school) ====================
    console.log('🧹 Creating 8000 non-teaching staff...');
    const nonTeachingData = Array.from({ length: 8000 }, (_, i) => ({
        school_id: schools[i % schools.length].id,
        full_name: generateName(),
        qualification: randomElement(['10th Pass', '12th Pass', 'Graduate', 'Post Graduate', 'ITI']),
        nature_of_work: randomElement(nonTeachingRoles),
        years_of_service: randomInt(1, 25),
        phone: `${randomInt(60000, 79999)}${String(i).padStart(5, '0')}`,
        created_at: generateDate(2015, 2025),
    }));

    await processBatch(nonTeachingData, 500, async (batch) => {
        await prisma.nonTeachingStaff.createMany({ data: batch });
    });
    console.log(`✅ Created 8000 non-teaching staff\n`);

    // ==================== STUDENT STRENGTH (20000 records - 5 classes × 4000 schools) ====================
    console.log('🎓 Creating student strength records...');
    const studentStrengthData: {
        school_id: string;
        class_level: number;
        boys: number;
        girls: number;
        sections: number;
        created_at: Date
    }[] = [];

    for (const school of schools) {
        for (const classLevel of classLevels) {
            studentStrengthData.push({
                school_id: school.id,
                class_level: classLevel,
                boys: randomInt(20, 200),
                girls: randomInt(20, 200),
                sections: randomInt(1, 6),
                created_at: generateDate(2023, 2025),
            });
        }
    }

    console.log(`📝 Inserting ${studentStrengthData.length} student strength records in batches...`);
    await processBatch(studentStrengthData, 1000, async (batch) => {
        await prisma.studentStrength.createMany({ data: batch });
    });
    console.log(`✅ Created ${studentStrengthData.length} student strength records\n`);

    // ==================== TASKS (2000 records) ====================
    console.log('📦 Creating 2000 tasks...');
    const taskData: {
        sealed_pack_code: string;
        source_location: string;
        destination_location: string;
        assigned_user_id: string;
        start_time: Date;
        end_time: Date;
        status: TaskStatus;
        is_double_shift: boolean;
        shift_type: string;
        expected_travel_time: number;
        created_at: Date;
    }[] = [];

    for (let i = 0; i < 2000; i++) {
        const startTime = generateFutureDate(90);
        const endTime = new Date(startTime);
        endTime.setHours(endTime.getHours() + randomInt(2, 10));

        let status: TaskStatus;
        if (i < 1000) status = 'COMPLETED';
        else if (i < 1600) status = 'IN_PROGRESS';
        else if (i < 1850) status = 'PENDING';
        else status = 'SUSPICIOUS';

        const sourceDistrict = getWeightedDistrict();
        const destDistrict = getWeightedDistrict();

        taskData.push({
            sealed_pack_code: generatePackCode(i),
            source_location: `${randomElement(locations)}, ${sourceDistrict.name}`,
            destination_location: `${randomElement(locations)}, ${destDistrict.name}`,
            assigned_user_id: randomElement(sebaOfficers).id,
            start_time: startTime,
            end_time: endTime,
            status,
            is_double_shift: randomBoolean(0.3),
            shift_type: randomElement(['MORNING', 'AFTERNOON']),
            expected_travel_time: randomInt(60, 300),
            created_at: generateDate(2024, 2025),
        });
    }

    await processBatch(taskData, 200, async (batch) => {
        await prisma.task.createMany({ data: batch });
    });

    const tasks = await prisma.task.findMany();
    console.log(`✅ Created ${tasks.length} tasks\n`);

    // ==================== TASK EVENTS (5000+ records) ====================
    console.log('📍 Creating task events...');
    const eventTypesTask: EventType[] = ['PICKUP_POLICE_STATION', 'ARRIVAL_EXAM_CENTER', 'OPENING_SEAL', 'SEALING_ANSWER_SHEETS', 'SUBMISSION_POST_OFFICE'];
    const legacyEventTypes: EventType[] = ['PICKUP', 'TRANSIT', 'FINAL'];
    const taskEvents: {
        task_id: string;
        event_type: EventType;
        image_url: string;
        image_hash: string;
        latitude: number;
        longitude: number;
        server_timestamp: Date;
        created_at: Date;
    }[] = [];

    for (const task of tasks) {
        const isLegacy = randomBoolean(0.2);
        const types = isLegacy ? legacyEventTypes : eventTypesTask;

        if (task.status === 'COMPLETED') {
            for (const eventType of types) {
                taskEvents.push({
                    task_id: task.id,
                    event_type: eventType,
                    image_url: `https://storage.example.com/events/${task.id}/${eventType}.jpg`,
                    image_hash: generateImageHash(),
                    latitude: randomDecimal(24.5, 31.5), // Haryana/UP/Bihar latitude range
                    longitude: randomDecimal(75.5, 88.5), // Haryana/UP/Bihar longitude range
                    server_timestamp: new Date(),
                    created_at: new Date(),
                });
            }
        } else if (task.status === 'IN_PROGRESS') {
            const numEvents = randomInt(1, types.length - 1);
            for (let j = 0; j < numEvents; j++) {
                taskEvents.push({
                    task_id: task.id,
                    event_type: types[j],
                    image_url: `https://storage.example.com/events/${task.id}/${types[j]}.jpg`,
                    image_hash: generateImageHash(),
                    latitude: randomDecimal(24.5, 31.5),
                    longitude: randomDecimal(75.5, 88.5),
                    server_timestamp: new Date(),
                    created_at: new Date(),
                });
            }
        }
    }

    console.log(`📝 Inserting ${taskEvents.length} task events in batches...`);
    await processBatch(taskEvents, 500, async (batch) => {
        await prisma.taskEvent.createMany({ data: batch });
    });
    console.log(`✅ Created ${taskEvents.length} task events\n`);

    // ==================== ATTENDANCE RECORDS (500 records) ====================
    console.log('📸 Creating ~500 attendance records...');
    const attendanceData: {
        task_id: string;
        user_id: string;
        image_url: string;
        image_hash: string;
        latitude: number;
        longitude: number;
        is_within_geofence: boolean;
        distance_from_target: number;
        location_type: string;
        server_timestamp: Date;
        created_at: Date;
    }[] = [];

    const attendanceSet = new Set<string>();
    const attendancePhotos = [
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&q=80',
        'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=400&q=80',
        'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=400&q=80',
        'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400&q=80',
        'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=400&q=80',
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&q=80',
        'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&q=80',
        'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=400&q=80',
    ];

    // Pick completed and in-progress tasks for attendance
    const attendanceTasks = tasks.filter(
        t => t.status === 'COMPLETED' || t.status === 'IN_PROGRESS'
    ).slice(0, 300);

    for (const task of attendanceTasks) {
        // Each task gets 1-2 attendance records (PICKUP, DESTINATION)
        const locationTypes = ['PICKUP', 'DESTINATION'];
        const numLocations = task.status === 'COMPLETED' ? 2 : 1;

        for (let l = 0; l < numLocations; l++) {
            const locType = locationTypes[l];
            const key = `${task.id}-${locType}`;
            if (attendanceSet.has(key)) continue;
            attendanceSet.add(key);

            const isWithin = randomBoolean(0.8); // 80% within geofence
            const distance = isWithin
                ? randomDecimal(5, 80, 2) // Close (within 80m)
                : randomDecimal(100, 500, 2); // Far

            // Spread timestamps over last 90 days
            const daysAgo = randomInt(1, 90);
            const stamp = new Date();
            stamp.setDate(stamp.getDate() - daysAgo);
            stamp.setHours(randomInt(7, 17), randomInt(0, 59), 0, 0);

            attendanceData.push({
                task_id: task.id,
                user_id: task.assigned_user_id,
                image_url: randomElement(attendancePhotos),
                image_hash: generateImageHash(),
                latitude: randomDecimal(24.5, 31.5),
                longitude: randomDecimal(75.5, 88.5),
                is_within_geofence: isWithin,
                distance_from_target: distance,
                location_type: locType,
                server_timestamp: stamp,
                created_at: stamp,
            });
        }
    }

    await processBatch(attendanceData, 200, async (batch) => {
        await prisma.attendance.createMany({ data: batch });
    });
    console.log(`✅ Created ${attendanceData.length} attendance records\n`);

    // ==================== AUDIT LOGS (3000 records) ====================
    console.log('📋 Creating 3000 audit logs...');
    const auditActions = [
        'USER_LOGIN', 'USER_LOGOUT', 'USER_REGISTERED', 'TASK_CREATED', 'TASK_UPDATED',
        'PROFILE_UPDATED', 'FACULTY_APPROVED', 'EVENT_CREATED', 'NOTICE_PUBLISHED'
    ];

    const auditData = Array.from({ length: 3000 }, () => ({
        user_id: randomBoolean(0.95) ? randomElement(users).id : null,
        action: randomElement(auditActions),
        entity_type: randomElement(['User', 'Task', 'Faculty', 'Event', 'Notice']),
        entity_id: randomElement(users).id,
        ip_address: `192.168.${randomInt(1, 255)}.${randomInt(1, 255)}`,
        created_at: generateDate(2024, 2025),
    }));

    await processBatch(auditData, 500, async (batch) => {
        await prisma.auditLog.createMany({ data: batch });
    });
    console.log(`✅ Created 3000 audit logs\n`);

    // ==================== EVENTS (1500 records) ====================
    console.log('📅 Creating 1500 events...');
    const eventData: {
        title: string;
        description: string;
        event_date: Date;
        event_end_date: Date | null;
        event_time: string;
        location: string;
        event_type: SchoolEventType;
        activity_type: string;
        flyer_url: string | null;
        male_participants: number;
        female_participants: number;
        is_active: boolean;
        school_id: string | null;
        district_id: string | null;
        created_by: string;
        created_at: Date;
    }[] = [];

    for (let i = 0; i < 1500; i++) {
        const isSchoolLevel = randomBoolean(0.7);
        const eventType = randomElement(schoolEventTypes);
        const eventDate = generateFutureDate(180);
        const eventEndDate = randomBoolean(0.3) ? new Date(eventDate.getTime() + randomInt(1, 3) * 24 * 60 * 60 * 1000) : null;
        const district = getWeightedDistrict();

        eventData.push({
            title: `${randomElement(['Annual', 'Monthly', 'Special', 'District'])} ${eventType} ${i + 1}`,
            description: `Event description for ${eventType}. This event aims to enhance the educational experience and bring together students, teachers, and parents for collaborative learning.`,
            event_date: eventDate,
            event_end_date: eventEndDate,
            event_time: `${randomInt(8, 17)}:${randomElement(['00', '30'])}`,
            location: `${randomElement(locations)}, ${district.name}`,
            event_type: eventType,
            activity_type: randomElement(activityTypes),
            flyer_url: randomBoolean(0.6) ? randomElement(unsplashEventPhotos) : null,
            male_participants: randomInt(5, 100),
            female_participants: randomInt(5, 120),
            is_active: randomBoolean(0.9),
            school_id: isSchoolLevel ? randomElement(schools).id : null,
            district_id: !isSchoolLevel ? district.id : null,
            created_by: randomElement([...headmasters.slice(0, 500), ...admins]).id,
            created_at: generateDate(2024, 2025),
        });
    }

    await processBatch(eventData, 200, async (batch) => {
        await prisma.event.createMany({ data: batch });
    });

    const events = await prisma.event.findMany();
    console.log(`✅ Created ${events.length} events\n`);

    // ==================== EVENT INVITATIONS (2500 records) ====================
    console.log('✉️  Creating 2500 event invitations...');
    const invitationSet = new Set<string>();
    const invitations: {
        event_id: string;
        user_id: string;
        status: InvitationStatus;
        rejection_reason: string | null;
        responded_at: Date | null;
        created_at: Date;
    }[] = [];

    for (const event of events.slice(0, 800)) {
        const numInvites = randomInt(2, 5);
        for (let j = 0; j < numInvites; j++) {
            const user = randomElement([...teachers.slice(0, 5000), ...headmasters.slice(0, 1000)]);
            const key = `${event.id}-${user.id}`;
            if (!invitationSet.has(key)) {
                invitationSet.add(key);
                invitations.push({
                    event_id: event.id,
                    user_id: user.id,
                    status: randomElement(['PENDING', 'ACCEPTED', 'REJECTED'] as InvitationStatus[]),
                    rejection_reason: randomBoolean(0.1) ? 'Unable to attend due to prior commitments' : null,
                    responded_at: randomBoolean(0.7) ? new Date() : null,
                    created_at: generateDate(2024, 2025),
                });
            }
        }
    }

    await processBatch(invitations, 500, async (batch) => {
        await prisma.eventInvitation.createMany({ data: batch });
    });
    console.log(`✅ Created ${invitations.length} event invitations\n`);

    // ==================== NOTICES (1000 records - ADMIN ONLY) ====================
    console.log('📢 Creating 1000 notices (admin-created only)...');
    const noticeData = Array.from({ length: 1000 }, (_, i) => {
        const type = randomElement(noticeTypes);
        const isSchoolLevel = randomBoolean(0.4);
        return {
            title: `${type} Notice ${i + 1} - ${randomElement(['Exam', 'Holiday', 'Meeting', 'Training', 'State Board Update'])}`,
            content: `This is an important ${type.toLowerCase()} notice for all stakeholders. Please read carefully and take necessary action.`,
            type: type,
            subject: (type === NoticeType.PAPER_SETTER || type === NoticeType.PAPER_CHECKER) ? randomElement(subjects) : null,
            venue: type === NoticeType.INVITATION ? `${randomElement(locations)}, ${getWeightedDistrict().name}` : null,
            event_time: type === NoticeType.INVITATION ? `${randomInt(9, 16)}:00` : null,
            event_date: type === NoticeType.INVITATION ? generateFutureDate(60) : null,
            published_at: new Date(),
            expires_at: randomBoolean(0.8) ? generateFutureDate(90) : null,
            is_active: randomBoolean(0.95),
            school_id: isSchoolLevel ? randomElement(schools).id : null,
            created_by: randomElement(admins).id,
            file_url: randomBoolean(0.3) ? `https://storage.example.com/notices/notice_${i}.pdf` : null,
            file_name: randomBoolean(0.3) ? `notice_${i}.pdf` : null,
            created_at: generateDate(2024, 2025),
            is_targeted: randomBoolean(0.3),
        };
    });

    await processBatch(noticeData, 200, async (batch) => {
        await prisma.notice.createMany({ data: batch });
    });
    console.log(`✅ Created 1000 notices\n`);

    // ==================== CIRCULARS (800 records - ADMIN ONLY) ====================
    console.log('📄 Creating 800 circulars (admin-created only)...');
    const circularData = Array.from({ length: 800 }, (_, i) => {
        const isDistrictLevel = randomBoolean(0.3);  // 30% district-level
        const isMultiSchool = !isDistrictLevel && randomBoolean(0.4);  // 40% of remaining are multi-school
        const district = getWeightedDistrict();
        return {
            circular_no: generateCircularNo(i + 1),
            title: `Circular ${i + 1} - ${randomElement(['Exam Schedule', 'Policy Update', 'Guidelines', 'Instructions', 'State Board Notification'])}`,
            description: `Official circular regarding administrative and academic matters for ${randomElement(['HSLC', 'HSSLC', 'Board Exams'])} examinations.`,
            file_url: randomBoolean(0.8) ? `https://storage.example.com/circulars/circular_${i}.pdf` : null,
            issued_by: randomElement(['State Board', 'State Government', 'District Office', 'Education Department', 'Chief Secretary']),
            issued_date: generateDate(2024, 2025),
            effective_date: generateFutureDate(30),
            is_active: randomBoolean(0.95),
            district_id: isDistrictLevel ? district.id : null,
            // Only set school_id for single-school circulars (not multi-school)
            school_id: (!isDistrictLevel && !isMultiSchool && randomBoolean(0.5)) ? randomElement(schools).id : null,
            created_by: randomElement(admins).id,
            created_at: generateDate(2024, 2025),
            _isMultiSchool: isMultiSchool,  // Marker for CircularSchool creation
            _districtId: district.id,  // Store for filtering schools
        };
    });

    await processBatch(circularData, 200, async (batch) => {
        await prisma.circular.createMany({
            data: batch.map(({ _isMultiSchool, _districtId, ...c }) => c)
        });
    });

    const circulars = await prisma.circular.findMany();
    console.log(`✅ Created ${circulars.length} circulars\n`);

    // ==================== CIRCULAR SCHOOLS (M2M for multi-school circulars) ====================
    console.log('🔗 Creating CircularSchool M2M entries for multi-school circulars...');
    const circularSchoolData: { circular_id: string; school_id: string }[] = [];

    // For each multi-school circular, link it to 3-8 random schools from a district
    for (let i = 0; i < circularData.length; i++) {
        const circularMeta = circularData[i];
        if (circularMeta._isMultiSchool) {
            const circular = circulars[i];
            // Get schools from the district
            const districtSchools = schools.filter(s => s.district_id === circularMeta._districtId);
            const numSchools = Math.min(randomInt(3, 8), districtSchools.length);

            // Pick random schools
            const shuffled = [...districtSchools].sort(() => 0.5 - Math.random());
            for (let j = 0; j < numSchools; j++) {
                circularSchoolData.push({
                    circular_id: circular.id,
                    school_id: shuffled[j].id,
                });
            }
        }
    }

    if (circularSchoolData.length > 0) {
        await processBatch(circularSchoolData, 500, async (batch) => {
            await prisma.circularSchool.createMany({ data: batch });
        });
    }
    console.log(`✅ Created ${circularSchoolData.length} CircularSchool M2M entries\n`);

    // ==================== HELPDESK TICKETS (500 records) ====================
    console.log('🎫 Creating 500 helpdesk tickets...');
    const helpdeskData = Array.from({ length: 500 }, () => {
        const user = randomElement(users);
        return {
            user_id: user.id,
            full_name: user.name,
            phone: user.phone,
            message: `Help needed with ${randomElement(['login issue', 'profile update', 'password reset', 'data correction', 'technical problem', 'form submission error', 'certificate request'])}`,
            is_resolved: randomBoolean(0.5),
            created_at: generateDate(2024, 2025),
        };
    });

    await processBatch(helpdeskData, 200, async (batch) => {
        await prisma.helpdesk.createMany({ data: batch });
    });
    console.log(`✅ Created 500 helpdesk tickets\n`);

    // ==================== NOTIFICATION LOGS (1500 records) ====================
    console.log('🔔 Creating 1500 notification logs...');
    const notificationData = Array.from({ length: 1500 }, () => {
        const user = randomElement(users);
        return {
            user_id: user.id,
            title: randomElement(['Task Update', 'Profile Approved', 'New Event', 'Important Notice', 'Exam Alert', 'Circular Published']),
            body: `You have a new notification regarding your ${randomElement(['task', 'profile', 'event', 'application', 'exam', 'school'])}`,
            type: randomElement(['TASK', 'PROFILE', 'NOTICE', 'EVENT', 'CIRCULAR']),
            is_read: randomBoolean(0.4),
            created_at: generateDate(2024, 2025),
        };
    });

    await processBatch(notificationData, 300, async (batch) => {
        await prisma.notificationLog.createMany({ data: batch });
    });
    console.log(`✅ Created 1500 notification logs\n`);

    // ==================== PAPER SETTER SELECTIONS (800 records) ====================
    console.log('📝 Creating 800 paper setter selections...');
    const selectionSet = new Set<string>();
    const paperSetterSelections: {
        teacher_id: string;
        coordinator_id: string;
        subject: string;
        class_level: number;
        selection_type: string;
        status: SelectionStatus;
        official_order_url: string | null;
        invitation_message: string;
        accepted_at: Date | null;
        created_at: Date;
    }[] = [];

    for (let i = 0; i < 800; i++) {
        const teacher = randomElement(teachers.slice(0, 5000));
        const coordinator = randomElement(admins);
        const subject = randomElement(subjects);
        const classLevel = randomElement([10, 12]);
        const key = `${teacher.id}-${subject}-${classLevel}`;

        if (!selectionSet.has(key)) {
            selectionSet.add(key);
            paperSetterSelections.push({
                teacher_id: teacher.id,
                coordinator_id: coordinator.id,
                subject: subject,
                class_level: classLevel,
                selection_type: randomElement(['PAPER_SETTER', 'EXAMINER']),
                status: randomElement(['INVITED', 'ACCEPTED'] as SelectionStatus[]),
                official_order_url: randomBoolean(0.5) ? `https://storage.example.com/orders/order_${i}.pdf` : null,
                invitation_message: 'You are invited to participate in the paper setting process for state board examinations.',
                accepted_at: randomBoolean(0.4) ? new Date() : null,
                created_at: generateDate(2024, 2025),
            });
        }
    }

    await processBatch(paperSetterSelections, 200, async (batch) => {
        await prisma.paperSetterSelection.createMany({ data: batch });
    });
    console.log(`✅ Created ${paperSetterSelections.length} paper setter selections\n`);

    // ==================== BANK DETAILS (500 records) ====================
    console.log('🏦 Creating 500 bank details...');
    const bankNames = ['State Bank of India', 'HDFC Bank', 'ICICI Bank', 'Axis Bank', 'Punjab National Bank', 'Bank of Baroda', 'Canara Bank'];
    const selectedTeachers = teachers.slice(0, 500);

    const bankData = selectedTeachers.map((teacher, i) => ({
        user_id: teacher.id,
        account_number: `${randomInt(100000000, 999999999)}`,
        account_name: teacher.name,
        ifsc_code: `${randomElement(['SBIN', 'HDFC', 'ICIC', 'UTIB', 'PUNB', 'BARB', 'CNRB'])}0${randomInt(100000, 999999)}`,
        bank_name: randomElement(bankNames),
        branch_name: `${getWeightedDistrict().name} Branch`,
        upi_id: randomBoolean(0.6) ? `${teacher.phone}@paytm` : null,
        created_at: generateDate(2023, 2025),
    }));

    await processBatch(bankData, 100, async (batch) => {
        await prisma.bankDetails.createMany({ data: batch });
    });
    console.log(`✅ Created 500 bank details\n`);

    // ==================== USER STARS (300 records) ====================
    console.log('⭐ Creating 300 user stars...');
    const starSet = new Set<string>();
    const userStars: {
        admin_id: string;
        starred_user_id: string;
        created_at: Date;
    }[] = [];

    for (let i = 0; i < 300; i++) {
        const admin = randomElement(admins);
        const starredUser = randomElement([...teachers.slice(0, 3000), ...headmasters.slice(0, 1000)]);
        const key = `${admin.id}-${starredUser.id}`;

        if (!starSet.has(key)) {
            starSet.add(key);
            userStars.push({
                admin_id: admin.id,
                starred_user_id: starredUser.id,
                created_at: generateDate(2024, 2025),
            });
        }
    }

    await prisma.userStar.createMany({ data: userStars });
    console.log(`✅ Created ${userStars.length} user stars\n`);

    // ==================== FORM SUBMISSIONS (2500+ records — balanced) ====================
    // Ensures ~500 schools have ALL 5 forms submitted/approved ("All submitted" filter)
    // and remaining schools have partial or no submissions ("Missing" filter)
    console.log('📋 Creating form submissions (balanced for missing/completed filters)...');
    const formSubmissions: {
        school_id: string;
        submitted_by: string;
        form_type: string;
        status: FormSubmissionStatus;
        rejection_reason: string | null;
        approved_by: string | null;
        submitted_at: Date | null;
        approved_at: Date | null;
        created_at: Date;
    }[] = [];

    // Group 1: ~500 schools with ALL 5 forms submitted/approved
    const completedSchools = schools.slice(0, 500);
    for (const school of completedSchools) {
        const hm = randomElement(headmasters);
        for (const formType of formTypes) {
            const status = randomElement(['SUBMITTED', 'APPROVED'] as FormSubmissionStatus[]);
            formSubmissions.push({
                school_id: school.id,
                submitted_by: hm.id,
                form_type: formType,
                status,
                rejection_reason: null,
                approved_by: status === 'APPROVED' ? randomElement(admins).id : null,
                submitted_at: new Date(),
                approved_at: status === 'APPROVED' ? new Date() : null,
                created_at: generateDate(2024, 2025),
            });
        }
    }

    // Group 2: ~300 schools with partial submissions (1-4 forms, some DRAFT/REJECTED)
    const partialSchools = schools.slice(500, 800);
    for (const school of partialSchools) {
        const hm = randomElement(headmasters);
        const numForms = randomInt(1, 4);
        const shuffledForms = [...formTypes].sort(() => 0.5 - Math.random()).slice(0, numForms);
        for (const formType of shuffledForms) {
            const status = randomElement(['DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED'] as FormSubmissionStatus[]);
            formSubmissions.push({
                school_id: school.id,
                submitted_by: hm.id,
                form_type: formType,
                status,
                rejection_reason: status === 'REJECTED' ? 'Incomplete information provided. Please verify and resubmit.' : null,
                approved_by: (status === 'APPROVED' || status === 'REJECTED') ? randomElement(admins).id : null,
                submitted_at: status !== 'DRAFT' ? new Date() : null,
                approved_at: (status === 'APPROVED' || status === 'REJECTED') ? new Date() : null,
                created_at: generateDate(2024, 2025),
            });
        }
    }
    // Group 3: remaining ~3200 schools have no submissions (show as "missing" in filter)

    console.log(`📝 Inserting ${formSubmissions.length} form submissions in batches...`);
    await processBatch(formSubmissions, 500, async (batch) => {
        await prisma.formSubmission.createMany({ data: batch });
    });
    console.log(`✅ Created ${formSubmissions.length} form submissions (500 schools completed, 300 partial, 3200 no submissions)\n`);

    // ==================== NOTICE RECIPIENTS (2000 records) ====================
    console.log('📬 Creating 2000 notice recipients for targeted notices...');
    const notices = await prisma.notice.findMany({ where: { is_targeted: true }, take: 500 });
    const noticeRecipientSet = new Set<string>();
    const noticeRecipients: {
        notice_id: string;
        user_id: string;
        is_read: boolean;
        read_at: Date | null;
    }[] = [];

    // If not enough targeted notices, use all notices
    const noticePool = notices.length > 0 ? notices : await prisma.notice.findMany({ take: 500 });

    for (const notice of noticePool) {
        const numRecipients = randomInt(2, 6);
        for (let j = 0; j < numRecipients; j++) {
            const user = randomElement([...teachers.slice(0, 3000), ...headmasters.slice(0, 1000)]);
            const key = `${notice.id}-${user.id}`;
            if (!noticeRecipientSet.has(key)) {
                noticeRecipientSet.add(key);
                const isRead = randomBoolean(0.4);
                noticeRecipients.push({
                    notice_id: notice.id,
                    user_id: user.id,
                    is_read: isRead,
                    read_at: isRead ? generateDate(2024, 2025) : null,
                });
            }
        }
    }

    if (noticeRecipients.length > 0) {
        await processBatch(noticeRecipients, 500, async (batch) => {
            await prisma.noticeRecipient.createMany({ data: batch });
        });
    }
    console.log(`✅ Created ${noticeRecipients.length} notice recipients\n`);

    // ==================== EXAM CENTERS (200 records) ====================
    console.log('🏛️  Creating 200 exam centers...');
    const examCenterData: {
        school_id: string;
        superintendent_id: string;
        assigned_by: string;
        is_active: boolean;
    }[] = [];

    // Use first 200 schools + their headmasters
    const usedSchoolIds = new Set<string>();
    const usedSuperintendentIds = new Set<string>();

    for (let i = 0; i < Math.min(200, schools.length, headmasters.length); i++) {
        const school = schools[i];
        const hm = headmasters[i];
        if (usedSchoolIds.has(school.id) || usedSuperintendentIds.has(hm.id)) continue;
        usedSchoolIds.add(school.id);
        usedSuperintendentIds.add(hm.id);

        examCenterData.push({
            school_id: school.id,
            superintendent_id: hm.id,
            assigned_by: randomElement(admins).id,
            is_active: randomBoolean(0.95),
        });
    }

    await processBatch(examCenterData, 100, async (batch) => {
        await prisma.examCenter.createMany({ data: batch });
    });

    const examCenters = await prisma.examCenter.findMany();
    console.log(`✅ Created ${examCenters.length} exam centers`);

    // Set is_center_superintendent = true for all assigned superintendents
    const superintendentIds = examCenters.map(ec => ec.superintendent_id);
    if (superintendentIds.length > 0) {
        await prisma.user.updateMany({
            where: { id: { in: superintendentIds } },
            data: { is_center_superintendent: true },
        });
        console.log(`✅ Set is_center_superintendent=true for ${superintendentIds.length} headmasters\n`);
    }

    // ==================== EXAM TRACKER EVENTS (ALL for today 2026-02-20 with variety) ====================
    console.log('📷 Creating exam tracker events for today (2026-02-20) with variety...');
    const trackerEventTypes: ExamTrackerEventType[] = [
        'TREASURY_ARRIVAL', 'CUSTODIAN_HANDOVER',
        'OPENING_MORNING', 'PACKING_MORNING', 'DELIVERY_MORNING',
        'OPENING_AFTERNOON', 'PACKING_AFTERNOON', 'DELIVERY_AFTERNOON',
    ];

    const trackerEvents: {
        user_id: string;
        school_id: string;
        event_type: ExamTrackerEventType;
        exam_date: Date;
        shift: string | null;
        image_url: string;
        image_hash: string;
        latitude: number;
        longitude: number;
        captured_at: Date;
        is_verified: boolean;
        verified_by: string | null;
        verified_at: Date | null;
    }[] = [];

    const trackerSet = new Set<string>();
    const todayDate = new Date('2026-02-20T00:00:00Z');
    const todayStr = '2026-02-20';

    // Each exam center gets 3–5 different event types for today
    // This gives us 600–1000 total tracker events, ALL for today
    for (let ci = 0; ci < examCenters.length; ci++) {
        const center = examCenters[ci];
        // Randomly pick 3–5 event types for this center (variety)
        const numEvents = randomInt(3, 5);
        const shuffledTypes = [...trackerEventTypes].sort(() => Math.random() - 0.5);
        const selectedTypes = shuffledTypes.slice(0, numEvents);

        for (let ei = 0; ei < selectedTypes.length; ei++) {
            const eventType = selectedTypes[ei];
            const key = `${center.superintendent_id}-${center.school_id}-${eventType}-${todayStr}`;

            if (!trackerSet.has(key)) {
                trackerSet.add(key);
                // ~20% verified/completed, 80% pending
                const isVerified = randomBoolean(0.2);
                const shift = eventType.includes('MORNING') ? 'MORNING'
                    : eventType.includes('AFTERNOON') ? 'AFTERNOON' : 'GENERAL';

                // Stagger captured_at times throughout the day (6 AM to 5 PM)
                const capturedAt = new Date('2026-02-20T00:00:00Z');
                // Morning events captured 6–11 AM, afternoon events 12–5 PM, general 6–10 AM
                if (shift === 'MORNING') {
                    capturedAt.setHours(6 + randomInt(0, 5));
                } else if (shift === 'AFTERNOON') {
                    capturedAt.setHours(12 + randomInt(0, 5));
                } else {
                    capturedAt.setHours(6 + randomInt(0, 4));
                }
                capturedAt.setMinutes(randomInt(0, 59));

                trackerEvents.push({
                    user_id: center.superintendent_id,
                    school_id: center.school_id,
                    event_type: eventType,
                    exam_date: todayDate,
                    shift,
                    image_url: randomElement(unsplashTrackerPhotos),
                    image_hash: generateImageHash(),
                    latitude: randomDecimal(24.5, 31.5),
                    longitude: randomDecimal(75.5, 88.5),
                    captured_at: capturedAt,
                    is_verified: isVerified,
                    verified_by: isVerified ? randomElement(admins).id : null,
                    verified_at: isVerified ? capturedAt : null,
                });
            }
        }
    }

    const verifiedCount = trackerEvents.filter(e => e.is_verified).length;
    console.log(`   📷 Total tracker events: ${trackerEvents.length} (${verifiedCount} verified/completed, ${trackerEvents.length - verifiedCount} pending)`);

    await processBatch(trackerEvents, 200, async (batch) => {
        await prisma.examTrackerEvent.createMany({ data: batch });
    });
    console.log(`✅ Created ${trackerEvents.length} exam tracker events (all for ${todayStr}, ~20% completed)\n`);

    // ==================== EXAM SCHEDULES (LARGE SCALE — REGULAR + COMPARTMENTAL) ====================
    // Generates 100s of records per date across Feb 1 – Mar 10, 2026
    // Past dates (before today Feb 20, 2026) show as "Completed" in the frontend
    console.log('📅 Creating exam schedules (REGULAR + COMPARTMENTAL) — Feb/early March 2026...');
    const examScheduleData: {
        exam_date: Date;
        class: ExamClass;
        subject: string;
        subject_category: SubjectCategory;
        exam_type: ExamType;
        exam_start_time: string;
        exam_end_time: string;
        exam_center_id: string;
        compartmental_group_id: string | null;
        is_active: boolean;
        created_by: string | null;
    }[] = [];

    const examScheduleSet = new Set<string>();

    // ---- REGULAR EXAM DATES (Feb 3 → Mar 8, every 2–3 days, ~14 dates) ----
    const regularExamDates = [
        '2026-02-03', '2026-02-05', '2026-02-07', '2026-02-10', '2026-02-12',
        '2026-02-14', '2026-02-17', '2026-02-19', '2026-02-20', '2026-02-21', '2026-02-24',
        '2026-02-26', '2026-02-28', '2026-03-03', '2026-03-05', '2026-03-08',
    ];

    // For each regular date, assign one exam per exam center (~200 records per date)
    for (const dateStr of regularExamDates) {
        const examDate = new Date(dateStr + 'T00:00:00Z');
        // Alternate subjects and classes across centers for variety
        for (let ci = 0; ci < examCenters.length; ci++) {
            const center = examCenters[ci];
            const examClass = ci % 2 === 0 ? 'CLASS_10' as ExamClass : 'CLASS_12' as ExamClass;
            // Rotate subjects so different centers get different subjects
            const subject = subjects[ci % subjects.length];
            const key = `${dateStr}-${examClass}-${subject}-${center.id}`;

            if (!examScheduleSet.has(key)) {
                examScheduleSet.add(key);
                const isCore = randomBoolean(0.7);
                const isPastDate = examDate < new Date('2026-02-20T00:00:00Z');
                examScheduleData.push({
                    exam_date: examDate,
                    class: examClass,
                    subject,
                    subject_category: isCore ? 'CORE' : 'VOCATIONAL',
                    exam_type: ExamType.REGULAR,
                    exam_start_time: '09:00',
                    exam_end_time: isCore ? '12:00' : '11:00',
                    exam_center_id: center.id,
                    compartmental_group_id: null,
                    is_active: !isPastDate, // Completed exams are inactive
                    created_by: randomElement(admins).id,
                });
            }
        }
    }

    // ---- COMPARTMENTAL EXAM DATES (Feb 4 → Mar 10, staggered, ~10 dates) ----
    const compartmentalExamDates = [
        '2026-02-04', '2026-02-06', '2026-02-09', '2026-02-11', '2026-02-16',
        '2026-02-18', '2026-02-20', '2026-02-23', '2026-02-25', '2026-03-02', '2026-03-07',
        '2026-03-10',
    ];

    // For each compartmental date, assign paired exams (morning + afternoon) per center
    for (const dateStr of compartmentalExamDates) {
        const examDate = new Date(dateStr + 'T00:00:00Z');
        const isPastDate = examDate < new Date('2026-02-20T00:00:00Z');

        for (let ci = 0; ci < examCenters.length; ci++) {
            const center = examCenters[ci];
            const examClass = ci % 2 === 0 ? 'CLASS_10' as ExamClass : 'CLASS_12' as ExamClass;
            // Pick two different subjects for morning/afternoon
            const morningSubject = subjects[(ci * 2) % subjects.length];
            const afternoonSubject = subjects[(ci * 2 + 1) % subjects.length];
            const groupId = crypto.randomUUID();

            const morningKey = `${dateStr}-${examClass}-${morningSubject}-${center.id}`;
            const afternoonKey = `${dateStr}-${examClass}-${afternoonSubject}-${center.id}`;

            if (!examScheduleSet.has(morningKey) && !examScheduleSet.has(afternoonKey)) {
                examScheduleSet.add(morningKey);
                examScheduleSet.add(afternoonKey);

                // Morning compartmental
                examScheduleData.push({
                    exam_date: examDate,
                    class: examClass,
                    subject: morningSubject,
                    subject_category: randomBoolean(0.7) ? 'CORE' : 'VOCATIONAL',
                    exam_type: ExamType.COMPARTMENTAL,
                    exam_start_time: '09:00',
                    exam_end_time: '12:00',
                    exam_center_id: center.id,
                    compartmental_group_id: groupId,
                    is_active: !isPastDate,
                    created_by: randomElement(admins).id,
                });

                // Afternoon compartmental
                examScheduleData.push({
                    exam_date: examDate,
                    class: examClass,
                    subject: afternoonSubject,
                    subject_category: randomBoolean(0.7) ? 'CORE' : 'VOCATIONAL',
                    exam_type: ExamType.COMPARTMENTAL,
                    exam_start_time: '14:00',
                    exam_end_time: '17:00',
                    exam_center_id: center.id,
                    compartmental_group_id: groupId,
                    is_active: !isPastDate,
                    created_by: randomElement(admins).id,
                });
            }
        }
    }

    await processBatch(examScheduleData, 200, async (batch) => {
        await prisma.examSchedule.createMany({ data: batch });
    });
    const regularCount = examScheduleData.filter(e => e.exam_type === 'REGULAR').length;
    const compartmentalCount = examScheduleData.filter(e => e.exam_type === 'COMPARTMENTAL').length;
    const completedCount = examScheduleData.filter(e => !e.is_active).length;
    console.log(`✅ Created ${examScheduleData.length} exam schedules (${regularCount} REGULAR + ${compartmentalCount} COMPARTMENTAL, ${completedCount} completed)\n`);

    // ==================== SUMMARY ====================
    console.log('\n═══════════════════════════════════════════════════════════════');
    console.log('📊 SEEDING COMPLETE - LARGE SCALE HARYANA/UP/BIHAR DATASET SUMMARY');
    console.log('═══════════════════════════════════════════════════════════════');
    console.log(`👥 Users:                    ${users.length}`);
    console.log(`   - SUPER_ADMIN:            ${users.filter(u => u.role === 'SUPER_ADMIN').length}`);
    console.log(`   - ADMIN:                  ${users.filter(u => u.role === 'ADMIN').length}`);
    console.log(`   - SEBA_OFFICER:           ${sebaOfficers.length}`);
    console.log(`   - HEADMASTER:             ${headmasters.length}`);
    console.log(`   - TEACHER:                ${teachers.length}`);
    console.log(`   - CENTER_SUPERINTENDENT:  ${examCenters.length} (via exam center assignment)`);
    console.log(`🗺️  Districts:                ${districts.length} (Haryana + Uttar Pradesh + Bihar)`);
    console.log(`🏫 Schools:                  ${schools.length}`);
    console.log(`👨‍🏫 Faculty:                  ${faculties.length}`);
    console.log(`📚 Teaching Assignments:     ${teachingAssignments.length}`);
    console.log(`🧹 Non-Teaching Staff:       8000`);
    console.log(`🎓 Student Strength:         ${studentStrengthData.length}`);
    console.log(`📦 Tasks:                    ${tasks.length}`);
    console.log(`📍 Task Events:              ${taskEvents.length}`);
    console.log(`📸 Attendance Records:       ${attendanceData.length}`);
    console.log(`📋 Audit Logs:               3000`);
    console.log(`📅 Events:                   ${events.length}`);
    console.log(`✉️  Event Invitations:        ${invitations.length}`);
    console.log(`📢 Notices:                  1000`);
    console.log(`📬 Notice Recipients:        ${noticeRecipients.length}`);
    console.log(`📄 Circulars:                800`);
    console.log(`🎫 Helpdesk Tickets:         500`);
    console.log(`🔔 Notification Logs:        1500`);
    console.log(`📝 Paper Setter Selections:  ${paperSetterSelections.length}`);
    console.log(`🏦 Bank Details:             500`);
    console.log(`⭐ User Stars:               ${userStars.length}`);
    console.log(`📋 Form Submissions:         ${formSubmissions.length} (500 completed + 300 partial)`);
    console.log(`🏛️  Exam Centers:             ${examCenters.length}`);
    console.log(`📷 Exam Tracker Events:      ${trackerEvents.length} (${verifiedCount} verified, all for today)`);
    console.log(`📅 Exam Schedules:           ${examScheduleData.length} (${regularCount} regular + ${compartmentalCount} compartmental, ${completedCount} completed)`);
    console.log('═══════════════════════════════════════════════════════════════');
    console.log('\n🎉 Database seeding completed successfully!');
    console.log('📝 Default password for all users: 12345678');
    console.log('\n💡 Data Proportions:');
    console.log(`   - Avg ${(schools.length / districts.length).toFixed(1)} schools per district`);
    console.log(`   - Avg ${(faculties.length / schools.length).toFixed(1)} faculty per school`);
    console.log(`   - Avg ${(teachingAssignments.length / teachingFaculty.length).toFixed(1)} assignments per teaching faculty`);
    console.log(`   - ~30% of users have profile pictures`);

    console.log('\n📊 District-wise User Distribution (for histogram):');
    for (const d of districtData) {
        const districtSchools = schools.filter(s => s.district_id === d.id);
        console.log(`   ${d.name.padEnd(15)}: ${districtSchools.length} schools (weight: ${d.weight})`);
    }
}

main()
    .catch((e) => {
        console.error('❌ Seeding failed:', e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });