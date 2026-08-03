const path = require('path');
const fs = require('fs');
const readLine = require('readline');

var stopN=15;//当文件路径长度大于10时停止访问 

const isNoRead = ['.git','System Volume Information','tmp','$RECYCLE.BIN','node_modules','view','src']; //需要过滤的文件夹，文件格式
const r1 = readLine.createInterface({
    input:process.stdin,
    output:process.stdout
});
r1.question('输入文件路径',(res)=>{
    getAll(res)
    r1.close()
})
function getAll(url){
    const result = readDirAll(url,0);
    // console.log("00result:",result);
    // writeMdJson(result)
    writeFileTree(result,stopN);
}
function readDirAll(url,index){
    let result = convertObj({path:url,title:path.basename(url),type:'directory',deep:index,extname:''})
    result.child = result.child || [];
    const res = fs.readdirSync(url);
    res.map(item=>{
        const subPath = path.join(url,item);//文件相对路径
        // console.log("01subPath:");
        // console.log("01subPath:",subPath,subPath.indexOf('System Volume Information'));
        //System Volume Information 是 windows 操作系统的系统文件夹，默认为隐藏属性，不可见，中文名称可以翻译为“系统卷标信息”。这个文件夹里就存储着系统还原的备份信息
        // console.log("01subPath:",subPath,subPath.indexOf('$RECYCLE.BIN'));
        if(subPath.indexOf('System Volume Information')==-1&&subPath.indexOf('$RECYCLE.BIN')==-1){
            // console.log("11111",item);
            if(item.indexOf('DumpStack')==-1&&item.indexOf('pagefile')==-1){
                const isDirectory = fs.statSync(subPath).isDirectory(); //是否是文件夹

                // console.log("02isDirectory:",isDirectory);
                const extname = path.extname(item); //文件后缀
                const isContain = (data) => isNoRead.includes(data)
                // console.log("03isContain:");
                if(isDirectory && !isContain(item)){ //递归继续读 过滤文件夹
                    result.child.push(readDirAll(subPath,index+1))
                }
                if(!isDirectory && !isContain(item) && !isContain(extname)){ //过滤文件后缀，文件名
                    //console.log("此处打印文件",item); //2025091701
                    result.child.push({path:subPath,title:path.basename(subPath),type:'file',deep:index+1,extname})
                }
            }
            
        }
    })
    // console.log("18result:",result);
    return result
}


function readDirAll2(url,index){
    let result = convertObj({path:url,title:path.basename(url),type:'directory',deep:index,extname:''})
    result.child = result.child || [];
    const res = fs.readdirSync(url);
    res.map(item=>{
        const subPath = path.join(url,item);//文件相对路径
        // console.log("01subPath:");
        // console.log("01subPath:",subPath,subPath.indexOf('System Volume Information'));
        //System Volume Information 是 windows 操作系统的系统文件夹，默认为隐藏属性，不可见，中文名称可以翻译为“系统卷标信息”。这个文件夹里就存储着系统还原的备份信息
        // console.log("01subPath:",subPath,subPath.indexOf('$RECYCLE.BIN'));
        if(subPath.indexOf('System Volume Information')==-1&&subPath.indexOf('$RECYCLE.BIN')==-1){
            const isDirectory = fs.statSync(subPath).isDirectory(); //是否是文件夹
            // console.log("02isDirectory:",isDirectory);
            const extname = path.extname(item); //文件后缀
            const isContain = (data) => isNoRead.includes(data)
            // console.log("03isContain:");
            if(isDirectory && !isContain(item)){ //递归继续读 过滤文件夹
                result.child.push(readDirAll(subPath,index+1))
            }
            if(!isDirectory && !isContain(item) && !isContain(extname)){ //过滤文件后缀，文件名
                //console.log("此处打印文件",item); //2025091701
                result.child.push({path:subPath,title:path.basename(subPath),type:'file',deep:index+1,extname})
            }
        }
    })
    // console.log("18result:",result);
    return result
}

function convertObj(obj){
 const {path,title,type,extname,deep} = obj
 return {path,title,extname,deep,type}
}
function writeMdJson(data){ //输出最终结构
    var idTime=+new Date()+"-";
    // console.log("00r1:",data.path);
    //var r1=data.path.replaceAll(/:\\/g,"-");
    //var r1=r1.replaceAll(/\\/g,"-");
   // console.log("01r1:",r1);

   var r1=data.path;
   var i=r1.indexOf(":");
   var r1=r1.slice(0,i);
   // console.log("02r1:",r1);
   fs.writeFile(idTime+r1+'-md.json',JSON.stringify(data),(res)=>{console.log(res)})
}
function writeFileTree(data,stopN){ //输出目录树结构
    if(!data) return
    const result = perorChild(data,0,stopN);
    // console.log("11result:",result);
    var idTime=+new Date()+"-";
    //var r1=data.path.replaceAll(/\\/g,"-");
    // console.log("01r1:",r1);
    var r1=data.path;
   var i=r1.indexOf(":");
   var r1=r1.slice(0,i);
   // console.log("02r1:",r1);
   fs.writeFile(idTime+r1+'-md.txt',result,(res)=>{console.log(res)})
}
function perorChild(data,index,stopN){
    // console.log("22data:",data.path);//
    var pathRes=data.path;
    // console.log("23pathRes:",pathRes);
    var arrRes=pathRes.split("\\");
    // console.log("25arrRes:",arrRes.length);
    let result ='';
    result+=`${getSpace(data.deep)}${data.title}\n`;

    if(arrRes.length==stopN){
        return result
    }

    data.child.map(item=>{
        console.lo
        const newChild = item.child || []
        if(newChild.length>0){
            result+=perorChild(item,item.deep)
        }else{
            result+=`${getSpace(item.deep)}${item.title}\n`;
        }
    });


    return result
}
function getSpace(index){
    let str = ''
    for(let i=1;i<=index;i++){
        str += '    '
    }
    str+='├──';
    return str
}