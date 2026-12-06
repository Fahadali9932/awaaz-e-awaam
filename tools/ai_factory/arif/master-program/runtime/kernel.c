/* Specialized inference for the two frozen networks. No libc, allocator or framework. */
#include "weights.h"
#define L 512
#define H 96
#define EX __attribute__((visibility("default")))
__attribute__((import_module("math"),import_name("exp"))) extern float mexp(float);
__attribute__((import_module("math"),import_name("log"))) extern float mlog(float);
static int words[L], chars[L*12];
static float x[L*H], y[L*H], pooled[2*H], joint[2*H+12], out[15], aux[L*6];
EX int word_ptr(void){return (int)(unsigned long)words;}
EX int char_ptr(void){return (int)(unsigned long)chars;}
EX int output_ptr(void){return (int)(unsigned long)out;}
static float sig(float a){return 1.f/(1.f+mexp(-a));}
static float gelu(float a){
 if(a>8.f)return a;if(a< -8.f)return 0.f;
 float z=a*.7071067811865475f;float u=z<0?-z:z;
 float t=1.f/(1.f+.3275911f*u);
 float e=1.f-(((((1.061405429f*t-1.453152027f)*t)+1.421413741f)*t-.284496736f)*t+.254829592f)*t*mexp(-u*u);
 return .5f*a*(1.f+(z<0?-e:e));
}
static void soft(float *a,int n){float m=a[0],sum=0;for(int j=1;j<n;j++)if(a[j]>m)m=a[j];for(int j=0;j<n;j++){a[j]=mexp(a[j]-m);sum+=a[j];}for(int j=0;j<n;j++)a[j]/=sum;}
static void dense(const float *a,const float *w,const float *b,float *r,int ni,int no){
 for(int o=0;o<no;o++){float s=b[o];for(int j=0;j<ni;j++)s+=w[o*ni+j]*a[j];r[o]=s;}
}
static void embedding(int n,int h,const float *we,const float *ce,const float *pw,const float *pb){
 for(int i=0;i<n;i++){
  float v[72];int wi=words[i];for(int j=0;j<48;j++)v[j]=we[wi*48+j];for(int j=48;j<72;j++)v[j]=0;
  int k=0;for(int c=0;c<12;c++){int id=chars[i*12+c];if(id){k++;for(int j=0;j<24;j++)v[j+48]+=ce[id*24+j];}}
  if(k)for(int j=48;j<72;j++)v[j]/=k;
  dense(v,pw,pb,x+i*h,72,h);for(int j=0;j<h;j++)x[i*h+j]=gelu(x[i*h+j]);
 }
}
static void block(int n,int h,int d,const float *w,const float *b,const float *nw,const float *nb){
 for(int i=0;i<n;i++){
  const float *left=i>=d?x+(i-d)*h:0,*middle=x+i*h,*right=i+d<n?x+(i+d)*h:0;
  for(int o=0;o<h;o++){
   float a=b[o];const float *q=w+o*h*3;
   if(left)for(int j=0;j<h;j++)a+=q[j]*left[j];
   for(int j=0;j<h;j++)a+=q[h+j]*middle[j];
   if(right)for(int j=0;j<h;j++)a+=q[2*h+j]*right[j];
   y[i*h+o]=middle[o]+gelu(a);
  }
  float mu=0,var=0;for(int j=0;j<h;j++)mu+=y[i*h+j];mu/=h;
  for(int j=0;j<h;j++){float q=y[i*h+j]-mu;var+=q*q;}var/=h;
  float inv=1.f/__builtin_sqrtf(var+1e-5f);
  for(int j=0;j<h;j++)y[i*h+j]=(y[i*h+j]-mu)*inv*nw[j]+nb[j];
 }
 for(int j=0;j<n*h;j++)x[j]=y[j];
}
static void pool(int n,int h){for(int j=0;j<h;j++){float sum=0,m=x[j];for(int i=0;i<n;i++){float a=x[i*h+j];sum+=a;if(a>m)m=a;}pooled[j]=sum/n;pooled[j+h]=m;}}
#define BLOCK(P,I,D) block(n,h,D,P##_blocks_##I##_conv_weight,P##_blocks_##I##_conv_bias,P##_blocks_##I##_norm_weight,P##_blocks_##I##_norm_bias)
EX int original(int n){
 if(n<1||n>L)return 0;int h=96;float lab[6],count[7],review[1];
 embedding(n,h,o_word_weight,o_char_weight,o_proj_weight,o_proj_bias);
 BLOCK(o,0,1);BLOCK(o,1,2);BLOCK(o,2,4);pool(n,h);
 dense(pooled,o_global_label_weight,o_global_label_bias,lab,2*h,6);
 for(int d=0;d<6;d++){
  float mx=-1e30f;
  for(int i=0;i<n;i++){float a=0;for(int j=0;j<h;j++)a+=x[i*h+j]*o_queries[d*h+j];aux[i*6+d]=a;if(a>mx)mx=a;}
  float denom=0,v=0;
  for(int i=0;i<n;i++){float a=mexp(aux[i*6+d]-mx),s=0;denom+=a;for(int j=0;j<h;j++)s+=x[i*h+j]*o_label_value[d*h+j];v+=a*s;}
  lab[d]+=v/denom+o_label_bias[d];
 }
 for(int j=0;j<2*h;j++)joint[j]=pooled[j];for(int j=0;j<6;j++)joint[2*h+j]=lab[j];
 dense(joint,o_count_weight,o_count_bias,count,2*h+6,7);soft(count,7);
 dense(joint,o_review_weight,o_review_bias,review,2*h+6,1);
 for(int j=0;j<6;j++)out[j]=sig(lab[j]);for(int j=0;j<7;j++)out[6+j]=count[j];out[13]=sig(review[0]);return 1;
}
EX int candidate(int n){
 if(n<1||n>L)return 0;int h=80;float lab[6],count[7],review[1],compound[1],top[6][4]={{0}};
 embedding(n,h,c_word_weight,c_char_weight,c_proj_weight,c_proj_bias);
 BLOCK(c,0,1);BLOCK(c,1,2);BLOCK(c,2,4);BLOCK(c,3,8);BLOCK(c,4,16);pool(n,h);
 for(int i=0;i<n;i++){
  float r[6],e[6];dense(x+i*h,c_role_weight,c_role_bias,r,h,6);soft(r,6);dense(x+i*h,c_active_weight,c_active_bias,e,h,6);
  for(int d=0;d<6;d++){float a=sig(e[d])*r[1];for(int j=0;j<4;j++)if(a>top[d][j]){float z=top[d][j];top[d][j]=a;a=z;}}
 }
 dense(pooled,c_global_label_weight,c_global_label_bias,lab,2*h,6);
 for(int j=0;j<2*h;j++)joint[j]=pooled[j];
 for(int d=0;d<6;d++){
  float a=top[d][0],b=(top[d][0]+top[d][1]+top[d][2]+top[d][3])/(n<4?n:4);
  joint[2*h+d]=a;joint[2*h+6+d]=b;
  float p=.45f*a+.55f*b;if(p<.0001f)p=.0001f;if(p>.9999f)p=.9999f;lab[d]+=mlog(p/(1.f-p));
 }
 dense(joint,c_count_weight,c_count_bias,count,2*h+12,7);soft(count,7);
 dense(joint,c_review_weight,c_review_bias,review,2*h+12,1);
 dense(joint,c_compound_weight,c_compound_bias,compound,2*h+12,1);
 for(int j=0;j<6;j++)out[j]=sig(lab[j]);for(int j=0;j<7;j++)out[6+j]=count[j];out[13]=sig(review[0]);out[14]=sig(compound[0]);return 1;
}
