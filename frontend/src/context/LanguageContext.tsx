import React, { createContext, useContext, useEffect, useState } from 'react';

export type UILanguage = 'en' | 'hi' | 'mr';

interface LanguageContextValue {
  lang: UILanguage;
  setLang: (lang: UILanguage) => void;
  t: (key: string) => string;
}

const TRANSLATIONS: Record<UILanguage, Record<string, string>> = {
  en: {
    app_title: 'HC-01 OPD',
    app_subtitle: 'Clinical Triage Command',
    nav_dashboard: 'Hospital Dashboard',
    nav_register: 'Patient Registration',
    nav_triage: 'AI Triage Assessment',
    nav_queue: 'Live Patient Queue',
    nav_records: 'Patient Records',
    nav_analytics: 'Analytics & Evaluation',
    nav_alerts: 'Emergency Alerts',
    nav_rules: 'Clinical Rules',
    nav_settings: 'Settings',
    nav_audit: 'Audit Logs',
    btn_register_patient: 'Register Patient',
    btn_sign_out: 'Sign Out',
    open_alerts: 'Open Emergency Alert',
    login_title: 'HC-01 OPD Triage Command',
    login_subtitle: 'Enterprise Clinical Triage & Queue Operations',
    login_username: 'Staff Username',
    login_password: 'Password',
    login_submit: 'Sign In to Clinical Workspace',
    login_demo_header: 'Quick Staff Accounts (Click to Fill)',
    login_fill_nurse: 'Fill Nurse Login',
    login_fill_admin: 'Fill Admin Login',
    dash_title: 'Hospital OPD Command Center',
    dash_subtitle: 'Live triage telemetry, emergency escalations, and department intake distribution',
    dash_refresh: 'Refresh Telemetry',
    kpi_today: 'Total Today',
    kpi_waiting: 'Patients Waiting',
    kpi_emergency: 'Emergency Cases',
    kpi_assessment: 'Under Assessment',
    kpi_completed: 'Completed Triages',
    kpi_avg_time: 'Avg Triage Time',
    chart_dept: 'Department-Wise Patient Distribution',
    chart_triage: 'Triage Level Distribution (1–5)',
    recent_regs: 'Recent Patient Registrations',
    all_records: 'All Records',
    live_alerts: 'Live Emergency Alerts',
    manage_all: 'Manage All',
    reg_title: 'Patient Registration & Intake',
    reg_subtitle: 'Register OPD arrival demographics, vital signs, medical history, and original-language complaint',
    reg_sec1: '1. Patient Identification & Demographics',
    reg_sec2: '2. Initial Vital Signs',
    reg_sec3: '3. Chief Complaint, Multilingual Input & Medical History',
    field_patient_name: 'Patient Name',
    field_use_anon: 'Use Anonymized ID',
    field_age: 'Age (Years)',
    field_sex: 'Sex',
    field_sbp: 'Systolic BP (mmHg)',
    field_dbp: 'Diastolic BP (mmHg)',
    field_pulse: 'Pulse Rate (bpm)',
    field_temp: 'Temperature',
    field_spo2: 'SpO2 (%)',
    field_complaint: 'Chief Complaint (Original Text Preserved Verbatim)',
    field_conditions: 'Known Medical Conditions (comma-separated)',
    field_medications: 'Current Medication List (comma-separated)',
    btn_save_patient: 'Register Patient',
    triage_title: 'AI Triage Assessment Engine',
    triage_subtitle: '9-step safety pipeline: vital validation, deterministic rules, multilingual normalization, ML classification, override & abstention',
    btn_run_triage: 'Run AI Triage Assessment',
    btn_running_triage: 'Running 9-Step Pipeline...',
    triage_final_decision: 'Final Triage Decision',
    triage_dept: 'Recommended Department',
    triage_ml_pred: 'ML Raw Prediction (Advisory Only)',
    triage_red_flags: 'Detected Red-Flag Symptoms',
    triage_explanation: 'Clinical Decision Explanation',
    triage_multilingual: 'Multilingual Preservation',
    triage_triggered_rules: 'Triggered Rules',
    queue_title: 'Live OPD Patient Queue',
    queue_subtitle: 'Priority-based emergency escalation with strict FIFO ordering within each priority tier',
    queue_sync: 'Sync Queue',
    alerts_title: 'Emergency Alerts & Overrides',
    alerts_subtitle: 'Mandatory safety escalations and abstentions requiring documented clinical action',
    records_title: 'Patient Records',
    records_subtitle: 'Longitudinal patient intake records, original complaints, vitals, and triage outcomes',
    menu_account_options: 'Account & Workspace',
    menu_settings: 'Workspace Settings',
    menu_audit: 'Audit Logs',
    menu_alerts: 'Emergency Alerts',
    menu_switch_account: 'Switch Staff Account',
    menu_logout: 'Log Out',
  },
  hi: {
    app_title: 'HC-01 ओपीडी',
    app_subtitle: 'क्लिनिकल ट्रायज कमांड',
    nav_dashboard: 'अस्पताल डैशबोर्ड',
    nav_register: 'रोगी पंजीकरण',
    nav_triage: 'एआई ट्रायज मूल्यांकन',
    nav_queue: 'लाइव रोगी कतार',
    nav_records: 'रोगी रिकॉर्ड',
    nav_analytics: 'एनालिटिक्स और मूल्यांकन',
    nav_alerts: 'आपातकालीन अलर्ट',
    nav_rules: 'क्लिनिकल नियम',
    nav_settings: 'सेटिंग्स',
    nav_audit: 'ऑडिट लॉग',
    btn_register_patient: 'रोगी पंजीकृत करें',
    btn_sign_out: 'लॉग आउट',
    open_alerts: 'सक्रिय आपातकालीन अलर्ट',
    login_title: 'HC-01 ओपीडी ट्रायज कमांड',
    login_subtitle: 'अस्पताल क्लिनिकल ट्रायज एवं कतार प्रबंधन',
    login_username: 'स्टाफ यूजरनेम',
    login_password: 'पासवर्ड',
    login_submit: 'क्लिनिकल वर्कस्पेस में साइन इन करें',
    login_demo_header: 'त्वरित स्टाफ खाते (भरने के लिए क्लिक करें)',
    login_fill_nurse: 'नर्स लॉगिन भरें',
    login_fill_admin: 'एडमिन लॉगिन भरें',
    dash_title: 'अस्पताल ओपीडी कमांड सेंटर',
    dash_subtitle: 'लाइव ट्रायज स्थिति, आपातकालीन चेतावनी और विभागवार वितरण',
    dash_refresh: 'रिफ्रेश करें',
    kpi_today: 'आज कुल रोगी',
    kpi_waiting: 'प्रतीक्षारत रोगी',
    kpi_emergency: 'आपातकालीन मामले',
    kpi_assessment: 'मूल्यांकन में',
    kpi_completed: 'पूर्ण मूल्यांकन',
    kpi_avg_time: 'औसत ट्रायज समय',
    chart_dept: 'विभागवार रोगी वितरण',
    chart_triage: 'ट्रायज स्तर वितरण (1–5)',
    recent_regs: 'हाल के रोगी पंजीकरण',
    all_records: 'सभी रिकॉर्ड',
    live_alerts: 'लाइव आपातकालीन अलर्ट',
    manage_all: 'सभी देखें',
    reg_title: 'रोगी पंजीकरण एवं प्रवेश',
    reg_subtitle: 'रोगी का विवरण, वाइटल संकेत, चिकित्सा इतिहास और मूल भाषा में शिकायत दर्ज करें',
    reg_sec1: '1. रोगी की पहचान एवं विवरण',
    reg_sec2: '2. प्रारंभिक वाइटल संकेत',
    reg_sec3: '3. मुख्य शिकायत, बहुभाषी इनपुट एवं इतिहास',
    field_patient_name: 'रोगी का नाम',
    field_use_anon: 'अनाम आईडी उपयोग करें',
    field_age: 'आयु (वर्ष)',
    field_sex: 'लिंग',
    field_sbp: 'सिस्टोलिक बीपी (mmHg)',
    field_dbp: 'डायस्टोलिक बीपी (mmHg)',
    field_pulse: 'नब्ज / पल्स (bpm)',
    field_temp: 'तापमान',
    field_spo2: 'ऑक्सीजन SpO2 (%)',
    field_complaint: 'मुख्य शिकायत (मूल पाठ सुरक्षित रहेगा)',
    field_conditions: 'ज्ञात बीमारियाँ (कॉमा से अलग करें)',
    field_medications: 'वर्तमान दवाइयाँ (कॉमा से अलग करें)',
    btn_save_patient: 'रोगी पंजीकृत करें',
    triage_title: 'एआई ट्रायज मूल्यांकन इंजन',
    triage_subtitle: '9-चरणीय सुरक्षा पाइपलाइन: वाइटल जांच, नियम, बहुभाषी विश्लेषण, एमएल वर्गीकरण एवं सुरक्षा ओवरराइड',
    btn_run_triage: 'एआई ट्रायज मूल्यांकन चलाएं',
    btn_running_triage: 'मूल्यांकन चल रहा है...',
    triage_final_decision: 'अंतिम ट्रायज निर्णय',
    triage_dept: 'अनुशंसित विभाग',
    triage_ml_pred: 'एमएल प्राथमिक अनुमान (सलाह हेतु)',
    triage_red_flags: 'गंभीर चेतावनी लक्षण',
    triage_explanation: 'क्लिनिकल निर्णय विवरण',
    triage_multilingual: 'बहुभाषी संरक्षण',
    triage_triggered_rules: 'लागू सुरक्षा नियम',
    queue_title: 'लाइव ओपीडी रोगी कतार',
    queue_subtitle: 'आपातकालीन प्राथमिकता और समान स्तर पर FIFO क्रम',
    queue_sync: 'कतार सिंक करें',
    alerts_title: 'आपातकालीन अलर्ट और ओवरराइड',
    alerts_subtitle: 'आपातकालीन चेतावनियाँ जिन्हें क्लिनिकल कार्रवाई दर्ज किए बिना बंद नहीं किया जा सकता',
    records_title: 'रोगी रिकॉर्ड',
    records_subtitle: 'रोगी का पूरा इतिहास, मूल शिकायत, वाइटल और ट्रायज परिणाम',
    menu_account_options: 'खाता और कार्यक्षेत्र',
    menu_settings: 'वर्कस्पेस सेटिंग्स',
    menu_audit: 'ऑडिट लॉग',
    menu_alerts: 'आपातकालीन अलर्ट',
    menu_switch_account: 'स्टाफ खाता बदलें',
    menu_logout: 'लॉग आउट',
  },
  mr: {
    app_title: 'HC-01 ओपीडी',
    app_subtitle: 'क्लिनिकल ट्रायज कमांड',
    nav_dashboard: 'रुग्णालय डॅशबोर्ड',
    nav_register: 'रुग्ण नोंदणी',
    nav_triage: 'एआय ट्रायज तपासणी',
    nav_queue: 'थेट रुग्ण रांग',
    nav_records: 'रुग्ण नोंदी',
    nav_analytics: 'विश्लेषण व मूल्यमापन',
    nav_alerts: 'आपत्कालीन सूचना',
    nav_rules: 'वैद्यकीय नियम',
    nav_settings: 'सेटिंग्ज',
    nav_audit: 'ऑडिट नोंदी',
    btn_register_patient: 'रुग्ण नोंदवा',
    btn_sign_out: 'लॉग आउट',
    open_alerts: 'सक्रिय आपत्कालीन सूचना',
    login_title: 'HC-01 ओपीडी ट्रायज कमांड',
    login_subtitle: 'रुग्णालय क्लिनिकल ट्रायज व रांग व्यवस्थापन',
    login_username: 'स्टाफ युझरनेम',
    login_password: 'पासवर्ड',
    login_submit: 'क्लिनिकल वर्कस्पेसमध्ये साइन इन करा',
    login_demo_header: 'त्वरित स्टाफ खाती (भरण्यासाठी क्लिक करा)',
    login_fill_nurse: 'नर्स लॉगिन भरा',
    login_fill_admin: 'अॅडमिन लॉगिन भरा',
    dash_title: 'रुग्णालय ओपीडी कमांड सेंटर',
    dash_subtitle: 'थेट ट्रायज स्थिती, आपत्कालीन सूचना आणि विभागनिहाय रुग्ण वितरण',
    dash_refresh: 'रिफ्रेश करा',
    kpi_today: 'आजचे एकूण रुग्ण',
    kpi_waiting: 'प्रतीक्षाधीन रुग्ण',
    kpi_emergency: 'आपत्कालीन रुग्ण',
    kpi_assessment: 'तपासणी सुरू',
    kpi_completed: 'पूर्ण तपासण्या',
    kpi_avg_time: 'सरासरी ट्रायज वेळ',
    chart_dept: 'विभागनिहाय रुग्ण वितरण',
    chart_triage: 'ट्रायज स्तर वितरण (1–5)',
    recent_regs: 'अलीकडील रुग्ण नोंदणी',
    all_records: 'सर्व नोंदी',
    live_alerts: 'थेट आपत्कालीन सूचना',
    manage_all: 'सर्व पहा',
    reg_title: 'रुग्ण नोंदणी व माहिती',
    reg_subtitle: 'रुग्णाची माहिती, व्हायटल चिन्हे, वैद्यकीय इतिहास आणि मूळ भाषेतील तक्रार नोंदवा',
    reg_sec1: '1. रुग्णाची ओळख व माहिती',
    reg_sec2: '2. प्राथमिक व्हायटल चिन्हे',
    reg_sec3: '3. मुख्य तक्रार, बहुभाषिक नोंद व वैद्यकीय इतिहास',
    field_patient_name: 'रुग्णाचे नाव',
    field_use_anon: 'अनामिक आयडी वापरा',
    field_age: 'वय (वर्षे)',
    field_sex: 'लिंग',
    field_sbp: 'सिस्टोलिक बीपी (mmHg)',
    field_dbp: 'डायस्टोलिक बीपी (mmHg)',
    field_pulse: 'नाडी / पल्स (bpm)',
    field_temp: 'तापमान',
    field_spo2: 'ऑक्सिजन SpO2 (%)',
    field_complaint: 'मुख्य तक्रार (मूळ मजकूर जतन राहील)',
    field_conditions: 'आधीचे आजार (स्वल्पविरामाने वेगळे करा)',
    field_medications: 'सध्याची औषधे (स्वल्पविरामाने वेगळे करा)',
    btn_save_patient: 'रुग्ण नोंदवा',
    triage_title: 'एआय ट्रायज तपासणी इंजिन',
    triage_subtitle: '9-टप्प्यांची सुरक्षा प्रक्रिया: व्हायटल तपासणी, नियम, बहुभाषिक विश्लेषण, एमएल वर्गीकरण व सुरक्षितता निर्णय',
    btn_run_triage: 'एआय ट्रायज तपासणी सुरू करा',
    btn_running_triage: 'तपासणी सुरू आहे...',
    triage_final_decision: 'अंतिम ट्रायज निर्णय',
    triage_dept: 'शिफारस केलेला विभाग',
    triage_ml_pred: 'एमएल प्राथमिक अंदाज (फक्त सल्ल्यासाठी)',
    triage_red_flags: 'गंभीर धोक्याची लक्षणे',
    triage_explanation: 'वैद्यकीय निर्णय स्पष्टीकरण',
    triage_multilingual: 'बहुभाषिक जतन',
    triage_triggered_rules: 'लागू सुरक्षा नियम',
    queue_title: 'थेट ओपीडी रुग्ण रांग',
    queue_subtitle: 'आपत्कालीन प्राधान्य आणि समान स्तरावर FIFO क्रमाने रुग्ण व्यवस्थापन',
    queue_sync: 'रांग सिंक करा',
    alerts_title: 'आपत्कालीन सूचना व ओव्हरराइड्स',
    alerts_subtitle: 'वैद्यकीय कारवाई नोंदवल्याशिवाय या आपत्कालीन सूचना बंद करता येत नाहीत',
    records_title: 'रुग्ण नोंदी',
    records_subtitle: 'रुग्णाचा संपूर्ण इतिहास, मूळ तक्रार, व्हायटल्स आणि ट्रायज परिणाम',
    menu_account_options: 'खाते आणि कार्यक्षेत्र',
    menu_settings: 'वर्कस्पेस सेटिंग्ज',
    menu_audit: 'ऑडिट नोंदी',
    menu_alerts: 'आपत्कालीन सूचना',
    menu_switch_account: 'स्टाफ खाते बदला',
    menu_logout: 'लॉग आउट',
  },
};

const LanguageContext = createContext<LanguageContextValue | undefined>(undefined);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<UILanguage>(() => {
    const saved = localStorage.getItem('hc01_ui_lang');
    return saved === 'hi' || saved === 'mr' ? saved : 'en';
  });

  const setLang = (next: UILanguage) => {
    setLangState(next);
    localStorage.setItem('hc01_ui_lang', next);
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const t = (key: string) => TRANSLATIONS[lang][key] ?? TRANSLATIONS.en[key] ?? key;

  return (
    <LanguageContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error('useLanguage must be used inside LanguageProvider');
  return ctx;
}

export const LanguageTabs: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { lang, setLang } = useLanguage();
  const options: { code: UILanguage; label: string }[] = [
    { code: 'en', label: 'EN' },
    { code: 'hi', label: 'हिंदी' },
    { code: 'mr', label: 'मराठी' },
  ];

  return (
    <div
      role="tablist"
      aria-label="Interface Language"
      className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5"
    >
      {options.map((opt) => {
        const active = lang === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => setLang(opt.code)}
            className={`rounded-md font-semibold transition ${
              compact ? 'px-2 py-1 text-[11px]' : 'px-2.5 py-1 text-xs'
            } ${
              active
                ? 'bg-[#0B5E57] text-white shadow-xs'
                : 'text-slate-600 hover:bg-white/60 hover:text-slate-900'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};
