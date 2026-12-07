/* Native equivalent of the frozen raw probability kernel.
 * Runs actual exported feature vectors and coefficients, never a generated dummy model.
 * Cachegrind simulates this kernel, not the Deno JIT or complete HTTP service.
 */
#define _POSIX_C_SOURCE 200809L
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <math.h>
#include <time.h>
#include <string.h>
#include <limits.h>

static void fail(const char *why){fprintf(stderr,"%s\n",why);exit(1);}
static double read_double(FILE *f){
 unsigned char bytes[8];uint64_t u=0;double d;
 if(fread(bytes,1,8,f)!=8)fail("truncated fixture");
 for(unsigned i=0;i<8;i++)u|=(uint64_t)bytes[i]<<(i*8);
 memcpy(&d,&u,8);if(!isfinite(d))fail("nonfinite fixture");return d;
}
static size_t dim(FILE *f,size_t max){
 double d=read_double(f);if(d<1||d>(double)max||floor(d)!=d)fail("invalid dimension");return (size_t)d;
}
static double secs(void){struct timespec t;if(clock_gettime(CLOCK_MONOTONIC,&t))fail("clock");return t.tv_sec+t.tv_nsec*1e-9;}
typedef struct{size_t dept;double intercept,a,b;double *w;} Fold;
static volatile double sink;
__attribute__((noinline))
void score_kernel(const double *x,size_t f,const Fold *folds,size_t k,size_t d,double *out){
 size_t counts[6]={0};
 for(size_t j=0;j<d;j++)out[j]=0;
 for(size_t j=0;j<k;j++){
  const Fold *v=&folds[j];double df=v->intercept;
  for(size_t i=0;i<f;i++){
   double fi=x[i];
   if(fi!=0.0)df+=v->w[i]*fi;
  }
  out[v->dept]+=1.0/(1.0+exp(v->a*df+v->b));counts[v->dept]++;
 }
 for(size_t j=0;j<d;j++)out[j]/=(double)counts[j];
}
int main(int argc,char **argv){
 if(argc!=3)fail("usage: kernel fixture repetitions");
 char *end=NULL;long reps=strtol(argv[2],&end,10);
 if(!end||*end||reps<1||reps>2000)fail("invalid repetition count");
 FILE *in=fopen(argv[1],"rb");if(!in)fail("fixture unavailable");
 size_t f=dim(in,100000),k=dim(in,64),n=dim(in,64),d=dim(in,6);
 if(d!=6||sizeof(double)!=8)fail("unsupported platform");
 Fold *folds=calloc(k,sizeof(*folds));double *x=calloc(n*f,sizeof(double)),*expect=calloc(n*d,sizeof(double));
 if(!folds||!x||!expect)fail("allocation");
 size_t counts[6]={0};
 for(size_t j=0;j<k;j++){
  double dept=read_double(in);
  if(dept<0||dept>=d||floor(dept)!=dept)fail("invalid department");
  folds[j].dept=(size_t)dept;counts[folds[j].dept]++;
  folds[j].intercept=read_double(in);folds[j].a=read_double(in);folds[j].b=read_double(in);
  folds[j].w=calloc(f,sizeof(double));if(!folds[j].w)fail("allocation");
  for(size_t i=0;i<f;i++)folds[j].w[i]=read_double(in);
 }
 for(size_t j=0;j<d;j++)if(!counts[j])fail("missing department");
 for(size_t i=0;i<n;i++){
  for(size_t j=0;j<f;j++)x[i*f+j]=read_double(in);
  for(size_t j=0;j<d;j++)expect[i*d+j]=read_double(in);
 }
 if(fgetc(in)!=EOF)fail("trailing data");
 fclose(in);
 double out[6],maxerr=0;
 for(size_t i=0;i<n;i++){
  score_kernel(x+i*f,f,folds,k,d,out);
  for(size_t j=0;j<d;j++){
   double err=fabs(out[j]-expect[i*d+j]);if(!isfinite(out[j])||err>1e-10)fail("native/Deno probability parity");
   if(err>maxerr)maxerr=err;
  }
 }
 printf("{\"features\":%zu,\"folds\":%zu,\"cases\":%zu,\"repetitions\":%ld,\"kernel_calls\":%zu,\"max_probability_error\":%.17g,\"rows\":[",f,k,n,reps,n*(size_t)(reps+1),maxerr);
 for(size_t i=0;i<n;i++){
  size_t z=0;for(size_t j=0;j<f;j++)if(x[i*f+j]!=0)z++;
  double t=secs();
  for(long r=0;r<reps;r++){score_kernel(x+i*f,f,folds,k,d,out);sink+=out[0];}
  double ms=(secs()-t)*1000.0/reps;
  printf("%s{\"id\":%zu,\"nonzero\":%zu,\"mean_ms\":%.9g}",i?",":"",i,z,ms);
 }
 printf("]}\n");
 for(size_t j=0;j<k;j++)free(folds[j].w);
 free(folds);free(x);free(expect);return 0;
}
