// Applied only by the guarded local custom server; production layout source is untouched.
module.exports=function(source){const indicator=__dirname+'/indicator.tsx';return `import {LocalTestingIndicator} from ${JSON.stringify(indicator)};\n`+source.replace('<Navigation />','<LocalTestingIndicator/><Navigation />')};
