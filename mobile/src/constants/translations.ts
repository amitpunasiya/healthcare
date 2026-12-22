export const translations = {
  en: {
    // Header & Brand
    appTagline: 'HOME VISIT HEALTHCARE',
    registrationTitle: 'Create Your Account',
    registrationSubtitle: 'Join Vitlojas to access or provide healthcare services',

    // Role Selection
    selectRoleTitle: 'I want to register as:',
    rolePatient: 'Patient / Customer',
    roleProvider: 'Healthcare Provider',
    roleLab: 'Diagnostic Lab',

    // Wizard Steps
    stepAccount: 'Account',
    stepDetails: 'Details',
    stepDocuments: 'Documents',
    stepBank: 'Bank Details',
    stepReview: 'Review & Submit',

    // Basic Account Details
    fullNameLabel: 'Full Name (as per Gov ID)',
    fullNamePlaceholder: 'e.g. Dr. Ramesh Sharma',
    emailLabel: 'Gmail Address',
    emailPlaceholder: 'yourname@gmail.com',
    phoneLabel: '10-Digit Mobile Number',
    phonePlaceholder: '9876543210',
    genderLabel: 'Gender',
    genderMale: 'Male',
    genderFemale: 'Female',
    genderOther: 'Prefer not to say',
    cityLabel: 'Service City / District',
    cityPlaceholder: 'e.g. Indore',
    referralCodeLabel: 'Referral Code (Optional)',
    referralCodePlaceholder: 'e.g. REF12345',

    // OTP Verification
    sendOtpBtn: 'Send Mobile OTP',
    sendingOtp: 'Sending OTP...',
    resendOtpBtn: 'Resend OTP',
    verifyOtpBtn: 'Verify Mobile OTP',
    verifyingOtp: 'Verifying...',
    phoneVerifiedBadge: 'Mobile Number Verified via SMS',
    enterOtpPlaceholder: 'Enter 6-digit OTP',

    // Professional Details (Step 2)
    categoryLabel: 'Select Healthcare Specialization',
    catPhysio: 'Physiotherapy',
    catOccupational: 'Occupational Therapy',
    catElder: 'Elder Care',
    qualificationLabel: 'Primary Qualification',
    qualificationPlaceholder: 'e.g. BPT / MPT / BSc Nursing',
    collegeNameLabel: 'College / Institute Name',
    collegeNamePlaceholder: 'e.g. MGM Medical College, Indore',
    courseNameLabel: 'Course / Degree Name',
    courseStatusLabel: 'Course Status',
    statusCompleted: 'Completed',
    statusStudying: 'Currently Studying (Student)',
    studentIdLabel: 'Student ID / Enrollment Number',
    studentIdPlaceholder: 'e.g. STU-2023-089',
    startYearLabel: 'Start Year',
    completionYearLabel: 'Completion Year',
    experienceTypeLabel: 'Experience Type',
    expFresher: 'Fresher (No Prior Experience)',
    expYears: 'Years of Experience',
    expMonths: 'Months of Experience',
    experienceValueLabel: 'Experience Duration',

    // Nurse Specific (Elder Care)
    nurseToggleLabel: 'Are you a Registered Nurse?',
    nurseToggleSub: 'Enable if you hold a nursing degree or state council registration',
    nursingQualLabel: 'Nursing Qualification',
    nursingRegNumLabel: 'Nursing Registration Number',

    // Lab Details
    labNameLabel: 'Laboratory / Centre Name',
    labCertNumberLabel: 'Lab Registration / License Number',
    labAddressLabel: 'Lab Street Address',
    ownerNameLabel: 'Owner Full Name',
    dmltQualLabel: 'DMLT Practitioner Qualification',
    dmltCertNumLabel: 'DMLT Certificate Number',

    // Document Uploads (Step 3)
    documentsTitle: 'Upload Verification Documents',
    documentsSubtitle: 'Upload clear scans or photos (JPG, PNG, PDF up to 10MB)',
    aadhaarLabel: 'Aadhaar Card (Front/Back)',
    panLabel: 'PAN Card',
    degreeLabel: 'Degree Certificate or Passing Certificate',
    studentIdDocLabel: 'Student ID Card Proof',
    profilePhotoLabel: 'Profile Photo / Selfie',
    nursingCertLabel: 'Nursing Degree or Council Registration',
    labCertDocLabel: 'Laboratory Registration Certificate',
    dmltCertDocLabel: 'DMLT Certificate',
    uploadBtn: 'Upload Document',
    replaceBtn: 'Replace Document',
    viewBtn: 'View',
    uploadedSuccess: 'Uploaded Successfully',
    docUnderReview: 'Under Review',
    docVerified: 'Verified',
    docRejected: 'Rejected',

    // Bank Details (Step 4)
    bankTitle: 'Bank Account for Payouts',
    bankSubtitle: 'Direct bank transfer for your session earnings and settlements',
    accountHolderLabel: 'Account Holder Name',
    accountHolderPlaceholder: 'As per bank passbook',
    accountNumberLabel: 'Bank Account Number',
    accountNumberPlaceholder: 'Enter bank account number',
    ifscLabel: 'IFSC Code',
    ifscPlaceholder: 'e.g. SBIN0001234',
    bankNameLabel: 'Bank Name',
    bankNamePlaceholder: 'e.g. State Bank of India',

    // Navigation & Buttons
    nextBtn: 'Next Step',
    backBtn: 'Back',
    submitApplicationBtn: 'Submit Application for Verification',
    submitting: 'Submitting...',
    saveProgressBtn: 'Save Progress & Exit',
    continueRegistrationBtn: 'Continue Registration',

    // Validation Errors
    errFillRequired: 'Please complete all mandatory fields marked with an asterisk (*).',
    errValidPhone: 'Please enter a valid 10-digit Indian mobile number.',
    errVerifyPhone: 'Please verify your mobile number with SMS OTP before continuing.',
    errValidEmail: 'Please enter a valid Gmail address (@gmail.com).',
    errUploadIdentity: 'Please upload at least one valid identity proof (Aadhaar or PAN).',
    errUploadDegree: 'Please upload your degree or student ID proof.',
    errBankDetails: 'Please provide valid bank account details including a valid 11-digit IFSC code.',

    // Registration Completion Dashboard
    dashTitle: 'Complete Your Provider Registration',
    dashSubtitle: 'Complete the remaining steps to finish setting up your Vitlojas provider account.',
    overallProgress: 'Overall Registration Progress',
    sectionPersonalTitle: '1. Personal Details',
    sectionPersonalSub: 'Full name, verified mobile, Gmail, gender, and service city',
    sectionProfessionalTitle: '2. Professional Details',
    sectionProfessionalSub: 'Specialization category, qualification, college, and experience',
    sectionDocumentsTitle: '3. Documents & Certificates',
    sectionDocumentsSub: 'Aadhaar, PAN, degree, and required professional certificates',
    sectionBankTitle: '4. Bank Details',
    sectionBankSub: 'Account holder, bank name, IFSC, and account number for payouts',
    sectionSubmissionTitle: '5. Final Submission',
    sectionSubmissionSub: 'Submit completed profile to Admin for marketplace approval',

    // Status Badges
    statusCompletedBadge: 'Completed',
    statusIncompleteBadge: 'Pending',
    statusUnderReviewBadge: 'Under Review',
    statusRejectedBadge: 'Action Required',
    statusNotStartedBadge: 'Not Started',
    statusReadyToSubmitBadge: 'Ready to Submit',
    statusLockedBadge: 'Locked',

    // Confirmation & Messages
    submittedPendingNotice: 'Your registration has been submitted and is awaiting verification.',
    allVerifiedNotice: 'Your provider registration is complete. Welcome to Vitlojas!',
    pendingRequirementsLabel: 'Pending Mandatory Requirements:',
    rejectedDocsAlertLabel: 'Rejected Documents (Replacement Required):',
    switchLangBtn: 'हिंदी में देखें (Switch to Hindi)',
  },

  hi: {
    // Header & Brand
    appTagline: 'घर पर स्वास्थ्य सेवा',
    registrationTitle: 'अपना खाता बनाएं',
    registrationSubtitle: 'स्वास्थ्य सेवाएं प्राप्त करने या प्रदान करने के लिए विट्लोजास से जुड़ें',

    // Role Selection
    selectRoleTitle: 'मैं इस रूप में पंजीकरण करना चाहता हूं:',
    rolePatient: 'मरीज / ग्राहक (Patient)',
    roleProvider: 'स्वास्थ्य सेवा प्रदाता (Provider)',
    roleLab: 'डायग्नोस्टिक लैब (Diagnostic Lab)',

    // Wizard Steps
    stepAccount: 'खाता',
    stepDetails: 'विवरण',
    stepDocuments: 'दस्तावेज़',
    stepBank: 'बैंक विवरण',
    stepReview: 'समीक्षा और सबमिट',

    // Basic Account Details
    fullNameLabel: 'पूरा नाम (सरकारी पहचान पत्र के अनुसार)',
    fullNamePlaceholder: 'उदा. डॉ. रमेश शर्मा',
    emailLabel: 'जीमेल पता (Gmail ID)',
    emailPlaceholder: 'yourname@gmail.com',
    phoneLabel: '10 अंकों का मोबाइल नंबर',
    phonePlaceholder: '9876543210',
    genderLabel: 'लिंग (Gender)',
    genderMale: 'पुरुष (Male)',
    genderFemale: 'महिला (Female)',
    genderOther: 'बताना नहीं चाहते',
    cityLabel: 'सेवा का शहर / जिला',
    cityPlaceholder: 'उदा. इंदौर',
    referralCodeLabel: 'रेफरल कोड (वैकल्पिक)',
    referralCodePlaceholder: 'उदा. REF12345',

    // OTP Verification
    sendOtpBtn: 'मोबाइल OTP भेजें',
    sendingOtp: 'OTP भेजा जा रहा है...',
    resendOtpBtn: 'OTP पुनः भेजें',
    verifyOtpBtn: 'मोबाइल OTP सत्यापित करें',
    verifyingOtp: 'सत्यापित किया जा रहा है...',
    phoneVerifiedBadge: 'मोबाइल नंबर SMS द्वारा सत्यापित',
    enterOtpPlaceholder: '6 अंकों का OTP दर्ज करें',

    // Professional Details (Step 2)
    categoryLabel: 'स्वास्थ्य सेवा विशेषज्ञता चुनें',
    catPhysio: 'फिजियोथेरेपी (Physiotherapy)',
    catOccupational: 'ऑक्यूपेशनल थेरेपी (Occupational Therapy)',
    catElder: 'एल्डर केयर (Elder Care)',
    qualificationLabel: 'प्राथमिक योग्यता (Qualification)',
    qualificationPlaceholder: 'उदा. BPT / MPT / BSc Nursing',
    collegeNameLabel: 'कॉलेज / संस्थान का नाम',
    collegeNamePlaceholder: 'उदा. एमजीएम मेडिकल कॉलेज, इंदौर',
    courseNameLabel: 'कोर्स / डिग्री का नाम',
    courseStatusLabel: 'कोर्स की स्थिति',
    statusCompleted: 'पूर्ण (Completed)',
    statusStudying: 'वर्तमान में अध्ययनरत (Student)',
    studentIdLabel: 'छात्र आईडी / नामांकन संख्या',
    studentIdPlaceholder: 'उदा. STU-2023-089',
    startYearLabel: 'प्रारंभ वर्ष',
    completionYearLabel: 'पूर्णता वर्ष',
    experienceTypeLabel: 'अनुभव का प्रकार',
    expFresher: 'फ्रेशर (कोई पूर्व अनुभव नहीं)',
    expYears: 'अनुभव के वर्ष',
    expMonths: 'अनुभव के महीने',
    experienceValueLabel: 'अनुभव की अवधि',

    // Nurse Specific (Elder Care)
    nurseToggleLabel: 'क्या आप एक पंजीकृत नर्स हैं?',
    nurseToggleSub: 'यदि आपके पास नर्सिंग डिग्री या स्टेट काउंसिल पंजीकरण है तो इसे सक्षम करें',
    nursingQualLabel: 'नर्सिंग योग्यता',
    nursingRegNumLabel: 'नर्सिंग पंजीकरण संख्या',

    // Lab Details
    labNameLabel: 'प्रयोगशाला / केंद्र का नाम',
    labCertNumberLabel: 'लैब पंजीकरण / लाइसेंस संख्या',
    labAddressLabel: 'लैब का पता',
    ownerNameLabel: 'मालिक का पूरा नाम',
    dmltQualLabel: 'DMLT योग्यता',
    dmltCertNumLabel: 'DMLT प्रमाण पत्र संख्या',

    // Document Uploads (Step 3)
    documentsTitle: 'सत्यापन दस्तावेज़ अपलोड करें',
    documentsSubtitle: 'स्पष्ट स्कैन या फोटो अपलोड करें (JPG, PNG, PDF 10MB तक)',
    aadhaarLabel: 'आधार कार्ड (आगे और पीछे)',
    panLabel: 'पैन कार्ड (PAN Card)',
    degreeLabel: 'डिग्री प्रमाणपत्र या पासिंग सर्टिफिकेट',
    studentIdDocLabel: 'छात्र आईडी कार्ड प्रमाण',
    profilePhotoLabel: 'प्रोफाइल फोटो / सेल्फी',
    nursingCertLabel: 'नर्सिंग डिग्री या काउंसिल रजिस्ट्रेशन',
    labCertDocLabel: 'प्रयोगशाला पंजीकरण प्रमाणपत्र',
    dmltCertDocLabel: 'DMLT प्रमाणपत्र',
    uploadBtn: 'दस्तावेज़ अपलोड करें',
    replaceBtn: 'दस्तावेज़ बदलें (Replace)',
    viewBtn: 'देखें',
    uploadedSuccess: 'सफलतापूर्वक अपलोड किया गया',
    docUnderReview: 'समीक्षाधीन',
    docVerified: 'सत्यापित',
    docRejected: 'अस्वीकृत',

    // Bank Details (Step 4)
    bankTitle: 'भुगतान के लिए बैंक खाता',
    bankSubtitle: 'आपकी सेवा कमाई और सेटलमेंट के लिए सीधा बैंक ट्रांसफर',
    accountHolderLabel: 'खाताधारक का नाम',
    accountHolderPlaceholder: 'बैंक पासबुक के अनुसार',
    accountNumberLabel: 'बैंक खाता संख्या',
    accountNumberPlaceholder: 'बैंक खाता संख्या दर्ज करें',
    ifscLabel: 'IFSC कोड',
    ifscPlaceholder: 'उदा. SBIN0001234',
    bankNameLabel: 'बैंक का नाम',
    bankNamePlaceholder: 'उदा. स्टेट बैंक ऑफ इंडिया',

    // Navigation & Buttons
    nextBtn: 'अगला कदम',
    backBtn: 'पीछे',
    submitApplicationBtn: 'सत्यापन के लिए आवेदन जमा करें',
    submitting: 'जमा किया जा रहा है...',
    saveProgressBtn: 'प्रगति सहेजें और बाहर निकलें',
    continueRegistrationBtn: 'रजिस्ट्रेशन जारी रखें',

    // Validation Errors
    errFillRequired: 'कृपया तारांकित (*) सभी अनिवार्य फ़ील्ड भरें।',
    errValidPhone: 'कृपया एक मान्य 10 अंकों का भारतीय मोबाइल नंबर दर्ज करें।',
    errVerifyPhone: 'कृपया जारी रखने से पहले SMS OTP से अपना मोबाइल नंबर सत्यापित करें।',
    errValidEmail: 'कृपया एक मान्य जीमेल पता (@gmail.com) दर्ज करें।',
    errUploadIdentity: 'कृपया कम से कम एक मान्य पहचान प्रमाण (आधार या पैन) अपलोड करें।',
    errUploadDegree: 'कृपया अपनी डिग्री या छात्र आईडी का प्रमाण अपलोड करें।',
    errBankDetails: 'कृपया 11 अंकों के मान्य IFSC कोड सहित सही बैंक खाता विवरण प्रदान करें।',

    // Registration Completion Dashboard
    dashTitle: 'अपना प्रोवाइडर रजिस्ट्रेशन पूरा करें',
    dashSubtitle: 'अपना विट्लोजास प्रोवाइडर खाता सक्रिय करने के लिए शेष चरणों को पूरा करें।',
    overallProgress: 'कुल रजिस्ट्रेशन प्रगति',
    sectionPersonalTitle: '1. व्यक्तिगत विवरण',
    sectionPersonalSub: 'पूरा नाम, सत्यापित मोबाइल, जीमेल, लिंग और सेवा शहर',
    sectionProfessionalTitle: '2. व्यावसायिक विवरण',
    sectionProfessionalSub: 'विशेषज्ञता श्रेणी, योग्यता, कॉलेज और अनुभव',
    sectionDocumentsTitle: '3. दस्तावेज़ और प्रमाणपत्र',
    sectionDocumentsSub: 'आधार, पैन, डिग्री और आवश्यक व्यावसायिक प्रमाणपत्र',
    sectionBankTitle: '4. बैंक विवरण',
    sectionBankSub: 'भुगतान के लिए खाताधारक, बैंक का नाम, IFSC और खाता संख्या',
    sectionSubmissionTitle: '5. अंतिम सबमिशन',
    sectionSubmissionSub: 'मार्केटप्लेस अनुमोदन के लिए एडमिन को आवेदन जमा करें',

    // Status Badges
    statusCompletedBadge: 'पूर्ण (Completed)',
    statusIncompleteBadge: 'लंबित (Pending)',
    statusUnderReviewBadge: 'समीक्षाधीन (Under Review)',
    statusRejectedBadge: 'कार्रवाई आवश्यक (Rejected)',
    statusNotStartedBadge: 'शुरू नहीं हुआ (Not Started)',
    statusReadyToSubmitBadge: 'सबमिट करने के लिए तैयार',
    statusLockedBadge: 'अवरुद्ध (Locked)',

    // Confirmation & Messages
    submittedPendingNotice: 'आपका पंजीकरण जमा कर दिया गया है और सत्यापन की प्रतीक्षा है।',
    allVerifiedNotice: 'आपका प्रोवाइडर पंजीकरण पूर्ण है। विट्लोजास में आपका स्वागत है!',
    pendingRequirementsLabel: 'बाकी अनिवार्य आवश्यकताएं:',
    rejectedDocsAlertLabel: 'अस्वीकृत दस्तावेज़ (प्रतिस्थापन आवश्यक):',
    switchLangBtn: 'Switch to English (अंग्रेज़ी में देखें)',
  },
};

export type LanguageCode = 'en' | 'hi';
