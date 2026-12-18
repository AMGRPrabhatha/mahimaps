// Shared preview teaching examples; never the default customer catalogue.
const uuid=n=>`00000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
export function previewCmsRows(){
 const tables={content_entries:[],media_assets:[],site_settings:[]};
 const add=(name,row)=>tables[name].push(row);
  ['page','tour','destination','service','testimonial','blog','faq'].forEach((kind,i)=>add('content_entries',{id:uuid(100+i),kind,slug:`sample-${kind}`,title:{page:'Sample About MahiMaps',tour:'Sample coastal escape',destination:'Sample Galle destination',service:'Sample private transfers',testimonial:'Sample traveller story',blog:'Sample island travel notes',faq:'How does a sample request work?'}[kind],summary:'Fictional preview content. Editing this record does not change the public website.',image_url:'/assets/images/galle-fort-hero.jpg',image_alt:'Galle Fort, Sri Lanka',category:kind==='tour'?'Cultural':'Preview',status:'published',sort_order:i,body:[{heading:'Your preview itinerary',text:'Try editing, reordering and saving this section.'}],metadata:kind==='tour'?{duration:'3 days',included:['Sample vehicle','Sample driver'],excluded:['Sample meals']}: {}}));
  [['Galle Fort','galle-fort-hero.jpg'],['Ella hills','ella-nine-arch.webp'],['Mirissa beach','mirissa-beach.webp']].forEach(([title,image],i)=>add('media_assets',{id:uuid(120+i),title,alt:title+', Sri Lanka',caption:'Preview sample photograph',category:'travel',published:true,sort_order:i,url:'/assets/images/'+image,archived_at:null}));
  add('site_settings',{id:uuid(130),key:'homepage',value:{title:'Sample preview homepage',description:'No public website changes',image:'/assets/images/galle-fort-hero.jpg',intro_image:'/assets/images/ella-nine-arch.webp',primary_label:'Request a Shared Taxi'}});
  add('site_settings',{id:uuid(131),key:'contact',value:{email:'team@example.invalid',phone:'+12025550199',address:'Sample local preview office'}});
 return tables;
}
